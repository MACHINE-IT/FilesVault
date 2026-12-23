'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import * as api from './api';
import type { ActivityAction, ReminderDays, UpdateDocumentInput } from './types';

export const vaultKeys = {
  all: ['vault'] as const,
  folders: () => [...vaultKeys.all, 'folders'] as const,
  folder: (id: string) => [...vaultKeys.all, 'folder', id] as const,
  documents: (opts: { under?: string; q?: string }) => [...vaultKeys.all, 'documents', opts] as const,
  trash: () => [...vaultKeys.all, 'trash'] as const,
  summary: () => [...vaultKeys.all, 'summary'] as const,
  activity: (opts?: { limit?: number; action?: ActivityAction }) => [...vaultKeys.all, 'activity', opts ?? {}] as const,
  reminders: () => [...vaultKeys.all, 'reminders'] as const,
  reminderDays: () => [...vaultKeys.all, 'reminder-days'] as const,
};

export const useFolders = () => useQuery({ queryKey: vaultKeys.folders(), queryFn: api.listFolders });
export const useFolder = (id: string) => useQuery({ queryKey: vaultKeys.folder(id), queryFn: () => api.getFolder(id), retry: false });
export const useDocuments = (opts: { under?: string; q?: string }) =>
  useQuery({ queryKey: vaultKeys.documents(opts), queryFn: () => api.listDocuments(opts), placeholderData: (prev) => prev });
export const useTrash = () => useQuery({ queryKey: vaultKeys.trash(), queryFn: api.listTrash });
export const useSummary = () => useQuery({ queryKey: vaultKeys.summary(), queryFn: api.getSummary });
export const useActivity = (opts: { limit?: number; action?: ActivityAction } = {}) =>
  useQuery({ queryKey: vaultKeys.activity(opts), queryFn: () => api.listActivity(opts), placeholderData: (prev) => prev });
export const useReminders = () => useQuery({ queryKey: vaultKeys.reminders(), queryFn: api.listReminders });

function useInvalidateVault() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: vaultKeys.all });
}

export function useRestoreDocument() {
  const invalidate = useInvalidateVault();
  return useMutation({
    mutationFn: (args: { id: string; title: string }) => api.restoreDocument(args.id),
    onSuccess: (_, { title }) => {
      toast.success(`Restored "${title}"`);
      return invalidate();
    },
    onError: () => toast.error('Could not restore the document. Try again in a moment.'),
  });
}

/** Moves to trash, then offers Undo in the toast (docs: "Destructive actions"). */
export function useTrashDocument() {
  const invalidate = useInvalidateVault();
  const restore = useRestoreDocument();
  return useMutation({
    mutationFn: (args: { id: string; title: string }) => api.trashDocument(args.id),
    onSuccess: (_, { id, title }) => {
      toast(`Moved "${title}" to trash`, { action: { label: 'Undo', onClick: () => restore.mutate({ id, title }) } });
      return invalidate();
    },
    onError: () => toast.error('Could not move the document to trash. Try again in a moment.'),
  });
}

export function usePurgeDocument() {
  const invalidate = useInvalidateVault();
  return useMutation({
    mutationFn: (args: { id: string; title: string }) => api.purgeDocument(args.id),
    onSuccess: (_, { title }) => {
      toast.success(`Permanently deleted "${title}"`);
      return invalidate();
    },
    onError: () => toast.error('Could not delete the document. Try again in a moment.'),
  });
}

export function useInvalidateAfterUpload() {
  return useInvalidateVault();
}

export const useReminderDays = () => useQuery({ queryKey: vaultKeys.reminderDays(), queryFn: api.getReminderDays });

export function useSaveReminderDays() {
  const invalidate = useInvalidateVault();
  return useMutation({
    mutationFn: (days: ReminderDays) => api.setReminderDays(days),
    onSuccess: () => {
      toast.success('Reminder setting saved');
      return invalidate();
    },
    onError: () => toast.error('Could not save the reminder setting. Try again in a moment.'),
  });
}

export function useUpdateDocument() {
  const invalidate = useInvalidateVault();
  return useMutation({
    mutationFn: (args: { id: string; input: UpdateDocumentInput }) => api.updateDocument(args.id, args.input),
    onSuccess: () => {
      toast.success('Details saved');
      return invalidate();
    },
    onError: (err) => toast.error(err instanceof api.ApiError ? err.message : 'Could not save the details. Try again in a moment.'),
  });
}

/** Our own messages are written for people; anything else gets the fallback. */
export function errorText(err: unknown, fallback: string): string {
  return err instanceof api.ApiError ? err.message : fallback;
}

function useErrorMessage(fallback: string) {
  return (err: unknown) => toast.error(errorText(err, fallback));
}

/** The error is shown next to the name field, where it can be fixed, so there is no toast for it. */
export function useCreateFolder() {
  const invalidate = useInvalidateVault();
  return useMutation({
    mutationFn: api.createFolder,
    onSuccess: () => invalidate(),
  });
}

export function useRenameFolder() {
  const invalidate = useInvalidateVault();
  return useMutation({
    mutationFn: (args: { id: string; name: string }) => api.renameFolder(args.id, args.name),
    onSuccess: () => {
      toast.success('Folder renamed');
      return invalidate();
    },
  });
}

export function useMoveFolder() {
  const invalidate = useInvalidateVault();
  const onError = useErrorMessage('Could not move the folder. Try again in a moment.');
  return useMutation({
    mutationFn: (args: { id: string; name: string; parentId: string | null }) => api.moveFolder(args.id, args.parentId),
    onSuccess: ({ targetName }, { name }) => {
      toast.success(`Moved "${name}" to ${targetName ? `"${targetName}"` : 'the top level'}`);
      return invalidate();
    },
    onError,
  });
}

export function useRestoreFolder() {
  const invalidate = useInvalidateVault();
  const onError = useErrorMessage('Could not restore the folder. Try again in a moment.');
  return useMutation({
    mutationFn: (args: { id: string; name: string }) => api.restoreFolder(args.id),
    onSuccess: (_, { name }) => {
      toast.success(`Restored "${name}" and what was inside`);
      return invalidate();
    },
    onError,
  });
}

/**
 * Deleting the folder you are looking at must leave the page: once the folder is gone the page would
 * show "not found". So the redirect lives here, in the hook, which outlives the dialog that started it.
 */
export function useDeleteFolder() {
  const invalidate = useInvalidateVault();
  const router = useRouter();
  const restore = useRestoreFolder();
  const onError = useErrorMessage('Could not delete the folder. Try again in a moment.');
  return useMutation({
    mutationFn: (args: { id: string; name: string; leaveTo?: string }) => api.deleteFolder(args.id),
    onSuccess: ({ documents }, { id, name, leaveTo }) => {
      if (leaveTo) router.replace(leaveTo);
      toast(documents === 0 ? `Moved "${name}" to trash` : `Moved "${name}" and ${documents === 1 ? '1 document' : `${documents} documents`} to trash`, {
        action: { label: 'Undo', onClick: () => restore.mutate({ id, name }) },
      });
      return invalidate();
    },
    onError,
  });
}

export function usePurgeFolder() {
  const invalidate = useInvalidateVault();
  const onError = useErrorMessage('Could not delete the folder. Try again in a moment.');
  return useMutation({
    mutationFn: (args: { id: string; name: string }) => api.purgeFolder(args.id),
    onSuccess: (_, { name }) => {
      toast.success(`Permanently deleted "${name}"`);
      return invalidate();
    },
    onError,
  });
}

export function useMoveDocument() {
  const invalidate = useInvalidateVault();
  return useMutation({
    mutationFn: (args: { id: string; title: string; folderId: string }) => api.moveDocument(args.id, args.folderId),
    onSuccess: ({ folderName, dropped }, { title }) => {
      toast.success(`Moved "${title}" to ${folderName}`, dropped.length ? { description: 'Details that do not apply there were removed.' } : undefined);
      return invalidate();
    },
    onError: () => toast.error('Could not move the document. Try again in a moment.'),
  });
}

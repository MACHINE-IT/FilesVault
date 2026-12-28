import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req } from '@nestjs/common';
import {
  createFolderSchema,
  moveFolderSchema,
  objectIdSchema,
  renameFolderSchema,
  type CreateFolderInput,
  type FolderDto,
  type TrashedFolderDto,
} from '@filesvault/shared';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { FreshSession } from '../auth/fresh-session.decorator.js';
import { FoldersService } from './folders.service.js';

const id = { schema: objectIdSchema } as const;

/** Thin on purpose: the owner comes from the session, everything else is the service's job. */
@Controller('folders')
export class FoldersController {
  constructor(
    private readonly folders: FoldersService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<FolderDto[]> {
    return this.folders.list(user.id);
  }

  @Get('trash')
  trash(@CurrentUser() user: AuthUser): Promise<TrashedFolderDto[]> {
    return this.folders.listTrash(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createFolderSchema }) body: CreateFolderInput): Promise<FolderDto> {
    return this.folders.create(user.id, body);
  }

  @Patch(':id')
  rename(@CurrentUser() user: AuthUser, @Param('id', id) folderId: string, @Body({ schema: renameFolderSchema }) body: { name: string }): Promise<FolderDto> {
    return this.folders.rename(user.id, folderId, body.name);
  }

  @Post(':id/move')
  @HttpCode(200)
  move(@CurrentUser() user: AuthUser, @Param('id', id) folderId: string, @Body({ schema: moveFolderSchema }) body: { parentId: string | null }): Promise<FolderDto> {
    return this.folders.move(user.id, folderId, body.parentId);
  }

  /** Moves the folder and everything in it to trash. Undo is "restore". */
  @Delete(':id')
  @HttpCode(204)
  trashFolder(@CurrentUser() user: AuthUser, @Param('id', id) folderId: string): Promise<void> {
    return this.folders.trash(user.id, folderId);
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(@CurrentUser() user: AuthUser, @Param('id', id) folderId: string): Promise<FolderDto> {
    return this.folders.restore(user.id, folderId);
  }

  /** Deletes a folder in trash for good. Needs a password check from the last five minutes. */
  @Delete(':id/permanent')
  @HttpCode(204)
  @FreshSession()
  async purge(@CurrentUser() user: AuthUser, @Param('id', id) folderId: string, @Req() request: Request): Promise<void> {
    await this.folders.purge(user.id, folderId);
    await this.audit.record({ action: 'folder_delete', userId: user.id, targetId: folderId, ip: request.ip, userAgent: request.headers['user-agent'] });
  }
}

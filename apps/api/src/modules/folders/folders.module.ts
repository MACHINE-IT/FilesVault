import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FolderTree, FolderTreeSchema } from '../../database/folder-tree.schema.js';
import { Folder, FolderSchema } from '../../database/folder.schema.js';
import { AuditModule } from '../audit/audit.module.js';
import { FoldersController } from './folders.controller.js';
import { FoldersService } from './folders.service.js';

@Module({
  imports: [
    AuditModule,
    MongooseModule.forFeature([
      { name: Folder.name, schema: FolderSchema },
      { name: FolderTree.name, schema: FolderTreeSchema },
    ]),
  ],
  controllers: [FoldersController],
  providers: [FoldersService],
  exports: [FoldersService],
})
export class FoldersModule {}

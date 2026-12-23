import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FolderTree, FolderTreeSchema } from '../../database/folder-tree.schema.js';
import { Folder, FolderSchema } from '../../database/folder.schema.js';
import { FoldersService } from './folders.service.js';

/**
 * Not imported by AppModule yet. The routes need a signed-in user to know whose folders to show, so the
 * controller arrives together with login.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Folder.name, schema: FolderSchema },
      { name: FolderTree.name, schema: FolderTreeSchema },
    ]),
  ],
  providers: [FoldersService],
  exports: [FoldersService],
})
export class FoldersModule {}

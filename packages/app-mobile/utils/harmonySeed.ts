// HarmonyOS POC seed data.
//
// This module inserts a small, self-contained notebook the first time the app
// runs on HarmonyOS in development mode. It exists only to give the POC
// something to browse and render, without requiring sync or E2EE. It is a
// no-op on every other platform and in production builds.
//
// See docs/harmony-poc.md for how this fits into the POC.

import Folder from '@joplin/lib/models/Folder';
import Note from '@joplin/lib/models/Note';
import Setting, { Env } from '@joplin/lib/models/Setting';
import { FolderIconType } from '@joplin/lib/services/database/types';
import Logger from '@joplin/utils/Logger';
import { isHarmony } from './platform';

const logger = Logger.create('harmonySeed');

export const SEED_FOLDER_TITLE = 'Harmony POC';

const seedNotes = [
	{
		title: 'Welcome to Joplin on HarmonyOS',
		body: [
			'# Welcome to Joplin on HarmonyOS',
			'',
			'This note is generated automatically by the HarmonyOS POC seed script.',
			'It exists so that the app has something to browse and render.',
			'',
			'## What works in this POC',
			'',
			'- Launching the app',
			'- Opening this notebook',
			'- Rendering Markdown in the note viewer',
			'',
			'## Not in scope',
			'',
			'Sync and end-to-end encryption are intentionally out of scope.',
		].join('\n'),
	},
	{
		title: 'Markdown rendering checklist',
		body: [
			'# Markdown rendering checklist',
			'',
			'Use this note to eyeball the renderer:',
			'',
			'1. Headings',
			'2. **Bold** and *italic* text',
			'3. `inline code`',
			'',
			'```js',
			'const greeting = "hello, harmony";',
			'console.log(greeting);',
			'```',
			'',
			'> A blockquote to check spacing.',
			'',
			'- [x] A checked checkbox',
			'- [ ] An unchecked checkbox',
		].join('\n'),
	},
	{
		title: 'Notes about the port',
		body: [
			'# Notes about the port',
			'',
			'This POC runs Joplin on top of React Native for OpenHarmony (RNOH).',
			'',
			'See `docs/harmony-poc.md` for the full plan and the list of',
			'third-party libraries that still need HarmonyOS adaptations.',
		].join('\n'),
	},
];

// Inserts the seed folder/notes if (and only if) the database has no folders
// yet. Returns the id of the created folder, or null when nothing was done.
export const insertHarmonySeedDataIfNeeded = async (): Promise<string|null> => {
	if (!isHarmony() || Setting.value('env') !== Env.Dev) return null;

	const existingFolders = await Folder.all();
	if (existingFolders.length > 0) return null;

	logger.info('Seeding HarmonyOS POC notebook');

	const folderIcon = {
		emoji: '📝',
		name: '',
		dataUrl: '',
		type: FolderIconType.Emoji,
	};
	const folder = await Folder.save({
		title: SEED_FOLDER_TITLE,
		icon: Folder.serializeIcon(folderIcon),
	});

	// Insert in reverse so that, since notes are ordered by creation, the first
	// note in the list is the first entry of seedNotes.
	for (let i = seedNotes.length - 1; i >= 0; i--) {
		const note = seedNotes[i];
		await Note.save({
			parent_id: folder.id,
			title: note.title,
			body: note.body,
		});
	}

	Setting.setValue('activeFolderId', folder.id);
	return folder.id;
};

export default insertHarmonySeedDataIfNeeded;

import type { ReactNode } from 'react';
import { getLang } from './i18n';
import { HELP_FR } from './help-content-fr';
import { K, type HelpArticle } from './help-kbd';

import {
  BookOpen, CalendarDays, Clapperboard, FolderKanban, HelpCircle, Inbox, Keyboard, ListChecks, MessagesSquare, Rocket, ShieldCheck,
} from 'lucide-react';

export type { HelpArticle };



const HELP_EN: HelpArticle[] = [
  {
    slug: 'getting-started', title: 'Getting started', icon: Rocket, summary: 'Sign in, set your password and profile, install the app.',
    sections: [
      { h: 'Your first sign-in', body: <p>Click <b>Continue with Google</b>. Once an admin has approved you, sign in again and fill in your profile. Or your studio manager creates your account and gives you a <b>temporary password</b>. The first time you sign in, the hub asks you to choose your own. Nobody — admins included — can ever see it.</p> },
      { h: 'Set up your profile', body: <p>Open <b>Settings</b> (click your name at the bottom-left) to add a photo, your job title and a short bio. Your profile at <code>/u/your-username</code> doubles as your <b>portfolio</b>: everything you deliver appears there automatically.</p> },
      { h: 'Install it like an app', body: <p>On iPhone: open the hub in Safari → Share → <b>Add to Home Screen</b>. On Android/Chrome: menu → <b>Install app</b>. On a Mac in Chrome: the install icon in the address bar.</p> },
      { h: 'Light or dark', body: <p>Click your name at the bottom-left to switch, or open Settings → Appearance and pick <b>Match my device</b>.</p> },
      { h: 'Language', body: <p>Open <b>Settings → Language</b> and pick English or Français. The choice is yours alone and is remembered on this device.</p> },
      { h: 'Forgot your password?', body: <p>On the sign-in page click <b>Forgot password?</b> and enter your e-mail — you get a link valid for 1 hour. Your manager can also set a new temporary password for you.</p> },
    ],
  },
  {
    slug: 'deliveries', title: 'Posting a delivery', icon: Clapperboard, summary: 'Share edits and footage — no more Drive links in the group.',
    sections: [
      { h: 'New delivery', body: <p>Press <K>D</K> or <b>New → Delivery</b> and drop your files. The hub suggests the title and the project; change them if needed. The post appears in the studio feed <b>immediately</b> while files upload in the background.</p> },
      { h: 'Versions', body: <p>Post again with the <b>same title on the same project</b> and the hub numbers it automatically: v2, v3… Reviewers can compare versions side by side.</p> },
      { h: 'Big files & bad Wi-Fi', body: <p>Uploads go in 8 MB pieces. If the connection drops, the tray in the bottom-right retries and <b>resumes where it stopped</b>. Keep the tab open until the tray says “complete” — you can keep working meanwhile.</p> },
      { h: 'Where do files go?', body: <p>Every file is stored once, in a predictable place. With Google Drive connected the layout is <code>Projects / Studio — Project / Your name /</code>. Use “Drive folder” on a post or project to open it.</p> },
    ],
  },
  {
    slug: 'review', title: 'Reviewing videos', icon: Clapperboard, summary: 'Notes pinned to the exact second, approvals and version compare.',
    sections: [
      { h: 'Open the review page', body: <p>Click any delivery to open it. The video plays with a timeline underneath.</p> },
      { h: 'Timecoded notes', body: <p>Pause where something needs fixing and type in the Notes box — the note is pinned to that moment (shown as a dot on the timeline). Click a dot or a timecode to jump there. Mark notes as done when fixed; their marker changes color.</p> },
      { h: 'Compare versions', body: <p>With more than one version, open the version menu and pick <b>Compare versions</b> to play two cuts side by side — play, pause and scrub together.</p> },
      { h: 'Approve or request changes', body: <p>Admins approve or request changes; the author gets notified instantly.</p> },
    ],
  },
  {
    slug: 'chat', title: 'Chat, voice notes & calls', icon: MessagesSquare, summary: 'Channels, project chats, direct messages, files and calls.',
    sections: [
      { h: 'Where to talk', body: <ul className="list-disc space-y-1 pl-5"><li><b>#general</b> and other channels — the whole studio.</li><li><b>Project chats</b> — one per project, the project team is added automatically. Deliveries posted to the project also appear there.</li><li><b>Direct messages</b> — 1:1 or small groups. Press <K>M</K>.</li></ul> },
      { h: 'Messages', body: <p><K>Enter</K> sends, <K>Shift</K>+<K>Enter</K> makes a new line. Type <code>@name</code> to mention someone (they get notified) or <code>@channel</code> for everyone. <code>**bold**</code> and <code>`code`</code> work. Press <K>↑</K> in an empty box to edit your last message.</p> },
      { h: 'Photos, videos & files', body: <p>Paste a screenshot, drag files onto the conversation, or use the paperclip. Everything shared is listed in the <b>Files</b> panel of the conversation.</p> },
      { h: 'Voice notes', body: <p>Click the microphone, speak, then <b>Send</b> (or Cancel). Your browser asks for microphone access the first time.</p> },
      { h: 'Threads, reactions & pins', body: <p>Hover a message to react, reply in a thread (keeps the channel tidy) or pin it (briefs, addresses, links). Pinned messages are in the conversation details.</p> },
      { h: 'Voice & video calls', body: <p>Use the phone or camera icon in any conversation. Up to 8 people, with mute, camera and screen sharing. Others see “N in call · Join” in the header. Calls run browser-to-browser (WebRTC).</p> },
    ],
  },
  {
    slug: 'tasks', title: 'Tasks', icon: ListChecks, summary: 'Plan who shoots, edits and delivers what — and by when.',
    sections: [
      { h: 'Create a task', body: <p>Press <K>C</K> anywhere. Give it a title, project, assignee, priority and due date. Each task gets an id like <code>PUM-12</code>.</p> },
      { h: 'Statuses', body: <p>Backlog → To do → In progress → In review → Done (or Canceled). Click the status icon to change it, or drag cards between columns on the board view.</p> },
      { h: 'Mine, asked for, everyone', body: <p>Three tabs: your tasks, the ones you asked for, and all of them. See them as a list or a board. Your open tasks are also on <b>Today</b>.</p> },
      { h: 'Deliver a task', body: <p>When the work is ready, click <b>Finish</b>: deliver your files for review, or just mark the task as done.</p> },
    ],
  },
  {
    slug: 'projects', title: 'Projects, files & calendar', icon: FolderKanban, summary: 'Where work lives: project timelines, your files, deadlines.',
    sections: [
      { h: 'Projects', body: <p>Each project has a delivery timeline, tasks board, all files, the brief, the team and its Drive folder. Change the status (Active, In review, Delivered, Archived) from the project page.</p> },
      { h: 'Private projects', body: <p>When you create a project, choose <b>Only for me</b> to keep it to yourself: nobody else sees it, admins included. Press <b>Publish to the team</b> on its page when it is ready. Everyone then gets a notification, and it can’t be made private again.</p> },
      { h: 'My files', body: <p>Your personal space for rushes, photos and documents. Create folders, upload, rename, delete. Admins can view (not edit) anyone’s files.</p> },
      { h: 'Share a file, folder or project', body: <p>Open the menu of a file or folder and choose <b>Share</b>. The button is also in the file preview, and at the top of a project you created: a project link shows every file delivered to it. Add people by e-mail — each gets their own link — or turn on <b>Anyone with the link</b> to get one link for any client. They can view and download without an account. Remove a person or turn the link off, and it stops working at once.</p> },
      { h: 'Calendar', body: <p>Month view of task due dates and project deadlines. Tick “Only my tasks” to focus.</p> },
    ],
  },
  {
    slug: 'inbox', title: 'Notifications', icon: Inbox, summary: 'Everything that needs you, behind the bell at the top right.',
    sections: [
      { h: 'What you get notified about', body: <p>Approvals and change requests, new projects published to the team, deliveries, comments and reactions on your work, task assignments and status changes, and being added to a project. Chat messages and calls are not in this list: they go straight to your devices.</p> },
      { h: 'Working through it', body: <p>One click opens the item. Switch to <b>Unread</b> to see only what’s new, and <b>Mark all read</b> when you’re done. New items also pop up as a toast while you work.</p> },
      { h: 'Red dots', body: <p>A red dot means something new is waiting there. It goes away once you open that page. When you come back to the hub, a small message under the bell sums up what you missed.</p> },
      { h: 'On your phone', body: <p>Open <b>Settings</b> and turn on <b>Notifications on this device</b>. On iPhone, first add the hub to your Home Screen from Safari’s Share menu and open it from there. Every new message in your conversations then pops up at once; mute a conversation to keep it quiet. Signing out turns notifications off on that device.</p> },
    ],
  },
  {
    slug: 'shortcuts', title: 'Keyboard shortcuts', icon: Keyboard, summary: 'Move around without the mouse.',
    sections: [{ h: 'All shortcuts', body: <p>Press <K>?</K> anywhere to see the full list. The most useful: <K>⌘</K>+<K>K</K> search, <K>C</K> new task, <K>D</K> new delivery, <K>M</K> new message, <K>G</K> then <K>C</K> chat, <K>G</K> then <K>I</K> inbox.</p> }],
  },
  {
    slug: 'admins', title: 'For admins', icon: ShieldCheck, summary: 'People, access, the overview and the activity log.',
    sections: [
      { h: 'Members', body: <p>More → Manage studio → People → <b>Add member</b>. Share the temporary password privately; they choose their own at first sign-in. You can change roles, disable an account, or set a new temporary password — you can never see their password.</p> },
      { h: 'Overview', body: <p>Deliveries and videos per person today, a 14-day trend, items waiting for review and storage used.</p> },
      { h: 'Files & activity', body: <p>Open anyone’s files (read-only) from their profile. The Activity tab records uploads, deliveries, deletions and sign-ins.</p> },
      { h: 'Privacy', body: <p>Direct messages stay private between their members — admins don’t see them. Public channels and project chats are visible to the studio.</p> },
    ],
  },
  {
    slug: 'faq', title: 'Troubleshooting', icon: HelpCircle, summary: 'Quick fixes for common problems.',
    sections: [
      { h: 'The page won’t open in Chrome', body: <p>Go to <code>chrome://net-internals/#hsts</code>, delete the domain policy for <code>localhost</code>, then open <code>http://localhost:3000</code> again (or use <code>http://127.0.0.1:3000</code>).</p> },
      { h: 'My microphone/camera doesn’t work', body: <p>Click the lock/camera icon in the address bar and allow Microphone (and Camera). Calls and voice notes need it.</p> },
      { h: 'An upload is stuck', body: <p>Check the tray in the bottom-right. Failed files have a retry button. Very large files keep uploading in the background as long as the tab stays open.</p> },
      { h: 'I can’t find a file', body: <p>Press <K>⌘</K>+<K>K</K> and type part of its name — search covers projects, deliveries, people and files.</p> },
    ],
  },
];

/** The guides in the reader's language (Settings → Language). */
export const helpArticles = (): HelpArticle[] => (getLang() === 'fr' ? HELP_FR : HELP_EN);

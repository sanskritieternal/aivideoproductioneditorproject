<!-- guide: pages | title: Distribution | page: DISTRIBUTION | summary: See every platform your projects are set to post to, with the time and the state of each one, and upload a video to YouTube as private. -->

# Distribution

Distribution lists every platform your projects are set to post to: the time, the project, and where each item is. It works across all your recent projects.

You can upload a finished video to YouTube from this page. It always goes up as private: only you can see it. For the other platforms you upload each item yourself and then mark it uploaded in the project.

## What you can do here
- See all items from all recent projects, in time order.
- See each item's state: Not ready, Ready to export, Exported, Uploaded or Overdue.
- See how many items are in each state.
- See when two items for the same platform are set for the same minute.
- Open a project from its item.
- Upload a video to YouTube as private, see how far it is, stop it, and carry on later.

## Steps
1. Open a project and go to Project work, then Publishing.
2. Tick each platform the film goes to, and set a time for it.
3. Choose the finished video for that platform.
4. Press "Export package". A folder is made in the project (Export and the platform name) with the caption, the tags and a readme.
5. Upload the video from that folder, with the caption, at the set time.
6. Press "Mark uploaded" in the project's Publishing step. The item turns to Uploaded here.

## Upload to YouTube
1. In Settings, Publishing accounts, paste the client ID of your own Google app (YouTube Data API v3 must be on). If Google refuses the sign-in, paste the client secret too.
2. Press "Sign in". Your browser opens. Allow "Manage your YouTube videos": the app needs it to upload.
3. Choose the finished video and check the title, the description and the tags. They are filled in from the open project.
4. Answer two questions: is it made for kids, and does it have realistic AI-made or changed content. YouTube asks for both.
5. If you want, choose a thumbnail (JPG or PNG, up to 2 MB).
6. Press "Upload as private…". A window shows the account, the file, the title and the privacy. Nothing is sent before you press "Upload as private" there.
7. When you are happy with the video, make it public in YouTube Studio. The app cannot do that.

- "Stop" keeps what was sent. "Resume" sends only the rest, also after the app was closed.
- If the file changed, or you signed in with another channel, the old upload cannot go on. Remove it and start again.
- The same form is on the Publishing step of a project. A finished upload is then marked in the project, with its link.
- An AI agent can fill in the form. It cannot upload.
- Google may keep videos of an app it has not checked as private for good. Google's own page on this is under "YouTube API audit".
- The daily limit of your Google app allows only a few uploads a day.

## What the states mean
- **Not ready**: a video, a caption, a time or a valid length is missing.
- **Ready to export**: everything needed for the package is there.
- **Exported**: the package folder has been written from the video and text that are chosen now.
- **Uploaded**: you marked it uploaded by hand, for the video and text that are chosen now.
- **Overdue**: its time has passed and it is not marked uploaded.

If the video or the text was changed after an export or an upload mark, the item goes back to Ready to export and says "Changed since the last export" (or "Changed since it was uploaded"). An item whose last export failed says "Last export failed".

## Good to know
- Distribution needs the desktop app, because it reads your project files.
- The page does not change your projects. Marking an upload, choosing a video and exporting are done in each project.
- The first 50 recent projects are read. Older projects are not shown.
- A project that cannot be read is named at the top of the page. Its items are not shown.
- Only YouTube can be uploaded to from the app. Other platforms are planned for later.
- Limits for each platform come from memory and are marked "not known" where unknown. Check them before you post.
- The bar at the top names the page and counts the items. The list is the same table as before, and an empty queue tells you what to do next.

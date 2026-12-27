# Agent share and Widget settings

## The dialog

`share-embed-dialog.tsx` shows one of two things. Without an access token there is
one explanation and one button, which creates a token (`create-access-token.tsx`).
With a token it shows the link, then the embedding options with a preview, then
the code. IDs and the token refresh are folded into "For developers". The dialog
and the menu item that opens it load on first use (`entry.tsx`).

What it says about access follows the server:

- The link carries the `beta` value of an API token. Whoever has the link can open
  the agent, without signing in, and runs use the models and knowledge bases of the
  token's owner. The server serves an agent only to the token of its owner, so a
  colleague's agent gets no link here.
- There is no switch per link. Deleting the token ends every link, embedded agent
  and API call made with it.
- `release=true` asks for the published version. The server refuses it for an agent
  that was never published, so the dialog warns and leads to publishing. The share
  page asks for the input fields of the same version.

Embed types: `fullscreen` is a block in the page, `widget` the floating button and
`page` an iframe over the whole page. `page` was added later; older builds read it as
`fullscreen`. Sites hold copies of the generated code, so `__tests__/embed-code.test.tsx`
pins it. New options must leave the code for the existing choices as it is, the way
`start_open=true` is written only when "Open when the page loads" is on.

## Settings

The editor's Share dialog saves its full configuration in
`dsl.globals['sys.widget_settings']` through the existing Agent update API.
This includes embed type, theme, avatar visibility, published-link preference,
locale, external user ID, streaming, mute, start open, text and all five colors.
Until somebody chooses a published or draft link, `published` follows the agent:
on once it has been published.

Saving uses the normal draft contract: it saves the current graph and clears
the canvas's published marker. Existing published versions remain unchanged.
The `published` setting controls generated links; it does not publish the graph.
After PUT succeeds, the editor reloads the canonical detail GET before confirming
success. Reopening the dialog and refreshing the editor restore the saved values.
Saving waits for a save that is under way. When the editor shows another canvas by
then, nothing is sent and the dialog says that the options were not saved.

The editor can open with a copy from an earlier visit, and so does the dialog. All
options are saved at once, so those not changed here follow what the server has: in
the open dialog as soon as the editor has read it (`share-settings.tsx`), and in a
save that was asked for before that, when it is its turn (`use-widget-settings.ts`).

The options are stored with the canvas but belong to the agent: restoring a version
(`version-dialog/restore.ts`) keeps those of now, and so does taking that back.

Widget URLs use `streaming`, `muted`, `start_open`, `widget_title`, `widget_subtitle`,
`widget_footer`, `widget_footer_link`, `widget_accent_color`,
`widget_background_color`, `widget_text_color`, `widget_header_text_color` and
`widget_footer_text_color`. `access.ts` owns URL encoding and parsing. Colors accept
three or six digit hex values and otherwise fall back to the widget defaults.
Choosing a theme in the dialog leaves the colors alone, so the same choice keeps
producing the same code. The dark chat background is a switch of its own.
Footer links accept HTTP(S); a hostname gets an HTTPS prefix. Invalid protocols,
control characters and embedded credentials render the footer as plain text.

`widget-theme.tsx` confines the validated palette to the existing `ScopedTheme`
subtree. Launcher, embedded window and standalone preview share the same settings.
Closing the standalone panel preserves its live conversation. Mute prevents both
opening and response notifications from allocating audio resources. Copy uses the
shared runtime message toolbar, which excludes thinking content.

Regression coverage lives in `__tests__/widget-settings.test.tsx`, with the existing
startup and lifecycle tests covering task inputs, session preservation and aborts.

## Images in a shared transcript

The share page and the Widget run with a beta token, independent of whoever is
signed in to the browser. `share-message-list.tsx` therefore closes the account's
images (`DocumentImageAccess` is false). For Markdown links to dataset images,
the renderer checks the API origin and path and extracts the ID. The share
reader accepts only the ID. These images, structured dataset images,
document thumbnails and previews use the share token alone. The server
checks the scope and tenant on each request. A refusal leaves the excerpt available, with no
account fallback or document download. The preview opens inside the details
sheet. Each share visit has its own image query keys without the credential.

`useDocumentImage` also reads an image the session's own tools made
(an answer's `/api/v1/documents/runtime/<file id>/image` link, or a tool row's
image) from `GET /api/v1/agentbots/{agent}/sessions/{session}/images/{file}`,
sending the beta token and never the account's token. The server opens only what
that session made; anything else, and any refusal, shows as unavailable. The
response passes the same checks as every other image (status, type, signature,
decoding) before an object URL exists. Until the run has reported its session,
there is nothing to read an image by.

Coverage: `src/api/__tests__/document-images.test.ts` (address, credentials, a
refused token) and `src/components/knowledge/__tests__/document-images.test.tsx`
(the list itself, with and without a session).

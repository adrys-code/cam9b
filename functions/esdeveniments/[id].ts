// Event crònicas live at /esdeveniments/<id> (same events table): same preview logic as /events/<id>.
// [id] is a single segment, so /esdeveniments itself (the archive) is never handled here.
export { onRequest } from '../events/[id]';

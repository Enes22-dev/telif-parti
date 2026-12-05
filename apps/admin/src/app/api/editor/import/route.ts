/** SEC: Node-only authenticated editor import; no public sanitizer proxy. */
import {editorHtmlImport} from '../../../../lib/setup-service';
export const runtime='nodejs';
export const POST=editorHtmlImport;

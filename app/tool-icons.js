// Each icon uses fixed facets so the drawer and the dock can share the same
// artwork without document-wide gradient IDs or extra rendering contexts.
const tools={
  market:`
    <path fill="#3452b1" d="M8 5 26 3a4 4 0 0 1 4 4v12L7 24l-4-3V9Z"/>
    <path fill="#8daaff" d="M3 7 24 3l3 2v14L3 23Z"/>
    <path fill="#dff2ff" d="M3 7 24 3l3 2-21 4Z"/>
    <path fill="#5782fd" d="M6 9 27 5v14L6 23Z"/>
    <path fill="#ffd080" d="m11 22 21-4 4 3v12l-21 4-4-3Z"/>
    <path fill="#fff1c0" d="m11 22 21-4 4 3-21 4Z"/>
    <path fill="#cb791e" d="m11 22 4 3v12l-4-3Z"/>
    <path fill="#fff" d="M9 14 18 12.4V9l6 4.2-6 6.2v-3.3L9 17.7Z"/>
    <path fill="#503413" d="m33 25-8 1.4v-3.1L19 29l6 3.7v-3.1l8-1.4Z"/>`,
  signals:`
    <path fill="#4671ea" d="m3 21 6-3 5 3v10l-6 3-5-3Zm11-7 6-3 5 3v16l-6 3-5-3Z"/>
    <path fill="#9ebdff" d="m3 21 5 3v10l-5-3Zm11-7 5 3v16l-5-3Z"/>
    <path fill="#edf8ff" d="m3 21 6-3 5 3-6 3Zm11-7 6-3 5 3-6 3Z"/>
    <path fill="#ce771a" d="m25 8 7-4 5 3v22l-7 4-5-3Z"/>
    <path fill="#ffd07b" d="m25 8 5 3v22l-5-3Z"/>
    <path fill="#fff1c3" d="m25 8 7-4 5 3-7 4Z"/>`,
  lab:`
    <path fill="#6182d5" d="M13 6h14v9l10 15q2 7-15 8Q0 37 3 29l10-14Z"/>
    <path fill="#cceaff" d="M13 6h11v10l9 15q-7 8-29 1l9-17Z"/>
    <path fill="#4774f6" d="m12 23 15-1 6 9q-9 8-26 0Z"/>
    <path fill="#243f9c" d="m23 22 4 1 6 8-6 3Z"/>
    <ellipse fill="#85caff" cx="19.5" cy="23" rx="7.5" ry="2.5"/>
    <path fill="#fff" d="M15 9h3v7l-8 14-2-1 7-13Z"/>
    <path fill="#eb9a37" d="M10 6h20v4q-8 5-20 0Z"/>
    <ellipse fill="#fff1c3" cx="20" cy="6" rx="10" ry="3.6"/>
    <ellipse fill="#87501f" cx="20" cy="6" rx="6" ry="1.8"/>
    <circle fill="#fff4c6" cx="21" cy="18" r="2.3"/>
    <circle fill="#fff" cx="18" cy="29" r="1.8"/>`,
  journal:`
    <path fill="#3450b0" d="M4 6 27 2l8 5v26l-24 5-7-5Z"/>
    <path fill="#ddebff" d="M4 6 27 2l8 5-24 5Z"/>
    <path fill="#91afff" d="m4 6 7 6v26l-7-5Z"/>
    <path fill="#537dff" d="m11 12 24-5v26l-24 5Z"/>
    <path fill="#3457ca" d="m11 12 4-1v26l-4 1Z"/>
    <path fill="#fff" d="m18 20 13-3v3l-13 3Zm0 6 10-2v3l-10 2Z"/>
    <path fill="#ffcf7e" d="m19 6 6-1 6 3v8l-3-2-3 3V10Z"/>`,
  risk:`
    <path fill="#3f61b3" d="m3 8 16-6 18 6v9q0 13-15 21h-4Q4 31 3 18Z"/>
    <path fill="#bedbff" d="M3 8 19 2l14 6v9q0 13-15 21Q3 30 3 17Z"/>
    <path fill="#fff" d="M3 8 19 2l14 6-5 3-10-4-10 4Z"/>
    <path fill="#5485ff" d="m7 11 11-4 11 4v6q0 10-11 16Q7 26 7 17Z"/>
    <path fill="#2648b0" d="m18 7 11 4v6q0 10-11 16Z"/>
    <path fill="#ffda8c" d="m10 19 3-3 4 4 7-8 3 3-10 11Z"/>`,
  replay:`
    <path fill="#486cce" d="M8 14C18-2 39 3 39 21A17 17 0 0 1 6 27l5-2c6 14 25 7 23-5C32 8 19 6 13 16l4 4H4V7Z"/>
    <path fill="#badaff" d="M7 10A17 17 0 1 1 3 24l5-1a12 12 0 1 0 3-10l4 4H2V5Z"/>
    <path fill="#fff" d="M7 10A17 17 0 0 1 34 9C25 3 17 4 9 12Z"/>
    <path fill="#d28828" d="m15 12 4 1 11 8-12 8-3-1Z"/>
    <path fill="#ffda8c" d="m15 12 12 8-12 8Z"/>`
}

export function toolIcon(key) {
  return `<svg class="tool-model" viewBox="0 0 40 40" width="34" height="34" aria-hidden="true" focusable="false">${tools[key]}</svg>`
}

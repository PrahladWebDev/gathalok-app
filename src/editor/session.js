// The writing screen and the form talk through this. Functions and long stories
// cannot be passed as navigation params, so the form leaves them here first.
//   { html, text, title, file, onChange, onFilled, onCover }
let current = null;
export const openWriter = (navigation, session) => { current = session; navigation.navigate('StoryWriter'); };
export const writerSession = () => current;
export const closeWriter = (s) => { if (current === s) current = null; };

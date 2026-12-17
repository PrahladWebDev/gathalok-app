// The story editor that runs inside the app. It is the website's own editor, so a tale written on the phone
// and one written on the website have exactly the same format.
// Build it with:  node editor/build.mjs ../gathalok/frontend
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@site/index.css';
import StoryEditor from '@site/components/story/StoryEditor';
import { readTale } from '@site/components/story/taleFile';
import { cleanHtml, htmlToText, htmlToWords, countWords, textToHtml } from '@site/components/story/storyFormat';
import { uploadImageFrom } from '@site/utils/uploadImage';
import { setup } from './shims/api';
import './app.css';                                   // last, so it wins over the website's styles

const tell = (type, data = {}) => window.ReactNativeWebView?.postMessage(JSON.stringify({ type, ...data }));

/* ─── Pictures come from the phone's own gallery ─── */
let waiting = null;                                   // the file box of the editor that asked for pictures
const realClick = HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click = function click() {
  if (this.type !== 'file') { realClick.call(this); return; }
  waiting = this; document.activeElement?.blur?.(); tell('pick', { many: this.multiple });
};
const toFile = ({ data, name }) => {
  const type = data.startsWith('iVBOR') ? 'image/png' : data.startsWith('UklGR') ? 'image/webp' : data.startsWith('R0lG') ? 'image/gif' : 'image/jpeg';
  const bin = atob(data); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name || 'picture.jpg', { type });
};
let picked = [];
const takePicture = (m) => {
  if (m.data) picked.push(toFile(m));
  if (!m.last) return;
  const box = waiting; const files = picked; waiting = null; picked = [];
  if (!box || !files.length) return;
  const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f));
  box.files = dt.files; box.dispatchEvent(new Event('change', { bubbles: true }));
};

const App = () => {
  const [start, setStart] = useState(null);
  const editor = useRef(null); const html = useRef(''); const timer = useRef(0); const queue = useRef([]);

  const send = useCallback((type = 'change') => {
    clearTimeout(timer.current); const clean = cleanHtml(html.current); const words = htmlToWords(clean);
    tell(type, { html: clean, text: htmlToText(clean), letters: words.length, words: countWords(words), failed: document.querySelectorAll('.se-img.is-failed').length });
  }, []);
  const changed = (h) => { html.current = h; clearTimeout(timer.current); timer.current = setTimeout(() => send(), 350); };

  const openFile = useCallback(async (text) => {
    let tale; try { tale = readTale(text); } catch { tell('filled', { error: 'That file could not be read.' }); return; }
    if (!tale.storyHtml && !Object.keys(tale.form).length) { tell('filled', { error: 'There is no tale in that file.' }); return; }
    const lost = editor.current?.load(tale.storyHtml) || 0; const notes = [...tale.notes];
    if (lost) notes.push(`${lost === 1 ? 'A picture' : `${lost} pictures`} in the file ${lost === 1 ? 'is' : 'are'} only on the computer that made it. Add ${lost === 1 ? 'it' : 'them'} here.`);
    tell('filled', { form: tale.form, notes, story: !!tale.storyHtml, cover: !!tale.cover });
    if (!tale.cover) return;
    try { tell('cover', { image: await uploadImageFrom(tale.cover) }); } catch (err) { tell('cover', { error: err.message }); }
  }, []);

  useEffect(() => {
    const look = (t) => { document.documentElement.dataset.theme = t.mode; Object.entries(t.vars).forEach(([k, v]) => document.documentElement.style.setProperty(k, v)); };
    const act = (m) => {
      if (m.type === 'start') { look(m.theme); setup(m); html.current = m.html || textToHtml(m.text || ''); setStart(html.current); } else if (m.type === 'picture') takePicture(m);
      else if (m.type === 'file') { if (editor.current) openFile(m.text); else queue.current.push(m); } else if (m.type === 'finish') send('finish'); else if (m.type === 'theme') look(m.theme);
    };
    window.GathaLok = (json) => act(JSON.parse(json));
    tell('ready');
  }, [openFile, send]);

  // A file can arrive before the editor is on the page.
  useEffect(() => {
    if (start === null) return undefined;
    const t = setInterval(() => { if (!editor.current || !document.querySelector('.ProseMirror')) return; clearInterval(t); tell('open'); queue.current.splice(0).forEach((m) => openFile(m.text)); }, 40);
    return () => clearInterval(t);
  }, [start, openFile]);

  if (start === null) return null;
  return <StoryEditor ref={editor} value={start} onChange={changed} onBusy={(n) => tell('busy', { uploading: n, failed: document.querySelectorAll('.se-img.is-failed').length })} />;
};

window.onerror = (m) => tell('problem', { message: String(m) });
createRoot(document.getElementById('root')).render(<App />);

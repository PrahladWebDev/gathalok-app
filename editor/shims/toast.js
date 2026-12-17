// Messages are shown by the app itself.
const tell = (tone) => (message) => window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'toast', message: String(message), tone }));
const toast = tell('info'); toast.error = tell('error'); toast.success = tell('success');
export default toast;

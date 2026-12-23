import './editor.css';

export const metadata = {
  title: 'DigiLab — Digicam photo editor',
  description: 'Try 21 digicam and film looks. Your photos stay on your device.'
};

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}

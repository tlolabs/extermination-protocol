import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GameShell } from './components/game-shell';
import './components/globals.css';

const root = document.getElementById('root');

if (!root) throw new Error('Game root element was not found.');

createRoot(root).render(
  <StrictMode>
    <GameShell />
  </StrictMode>,
);

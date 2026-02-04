import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

console.log("Starting App...");

const container = document.getElementById('root');

if (!container) {
  console.error("Root element not found");
} else {
  try {
    const root = createRoot(container);
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
    console.log("App rendered");
  } catch (error) {
    console.error("Failed to render app:", error);
    container.innerText = "Failed to start application. See console for details.";
  }
}

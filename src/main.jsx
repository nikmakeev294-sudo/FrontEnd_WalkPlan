import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App.jsx';

const root = document.getElementById('root');
const data = document.getElementById('walkplan-data');
const initialData = data ? JSON.parse(data.textContent) : undefined;
const app = <BrowserRouter><App initialData={initialData} /></BrowserRouter>;

if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);

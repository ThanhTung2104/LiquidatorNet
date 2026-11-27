import React from 'react';
import {createRoot} from 'react-dom/client';
import TestnetPanel from './TestnetPanel';
import TopNav from './TopNav';
import './testnet.css';
createRoot(document.getElementById('root')).render(<><TopNav/><TestnetPanel/></>);

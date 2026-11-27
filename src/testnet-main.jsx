import React from 'react';
import {createRoot} from 'react-dom/client';
import TestnetTab from './TestnetTab';
import TopNav from './TopNav';
import './testnet.css';
createRoot(document.getElementById('root')).render(<><TopNav/><TestnetTab/></>);

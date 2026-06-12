import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'antd/dist/reset.css';
import OrdersApp from './OrdersApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OrdersApp />
  </StrictMode>,
);

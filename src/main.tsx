import React from 'react';
import ReactDOM from 'react-dom/client';
import { App as AntApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import XuguangOS from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#0a84ff',
          colorInfo: '#0a84ff',
          colorBgLayout: '#f5f5f7',
          colorText: '#111318',
          colorTextSecondary: '#6e737d',
          colorBorder: 'rgba(17, 24, 39, 0.10)',
          borderRadius: 12,
          borderRadiusLG: 20,
          fontFamily: "'SF Pro Display', Inter, -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
        },
        components: {
          Card: { headerFontSize: 16 },
          Button: { controlHeight: 38 },
          Tabs: { itemSelectedColor: '#0a84ff', inkBarColor: '#0a84ff' },
        },
      }}
    >
      <AntApp>
        <XuguangOS />
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);

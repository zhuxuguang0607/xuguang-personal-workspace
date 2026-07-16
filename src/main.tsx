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
          colorPrimary: '#2251ff',
          colorInfo: '#2251ff',
          colorSuccess: '#177b57',
          colorBgLayout: '#f3f4f6',
          colorText: '#051c2c',
          colorTextSecondary: '#66717d',
          colorBorder: '#d8dde5',
          borderRadius: 4,
          borderRadiusLG: 6,
          fontFamily: "'SF Pro Display', Inter, -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
        },
        components: {
          Card: { headerFontSize: 16 },
          Button: { controlHeight: 38 },
          Tabs: { itemSelectedColor: '#2251ff', inkBarColor: '#2251ff' },
        },
      }}
    >
      <AntApp>
        <XuguangOS />
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);

import React from 'react';
import Providers from '../components/Providers';
import AppLayout from '../components/AppLayout';

export const metadata = {
  title: 'Knaq IoT - Alert Triage & Resolution Platform',
  description: 'A full-stack triage system for acknowledges, assignments, and resolution workflows of IoT equipment sensors.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body style={{ margin: 0, padding: 0, minHeight: '100vh' }}>
        <Providers>
          <AppLayout>
            {children}
          </AppLayout>
        </Providers>
      </body>
    </html>
  );
}

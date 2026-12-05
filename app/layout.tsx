import type {Metadata, Viewport} from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#050505',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: 'Monitor de Temporais | Alertas e Clima em Tempo Real',
  description: 'Aplicativo PWA de monitoramento de temporais, radar e avisos oficiais do INMET com sirene de alerta e suporte offline.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Temporais',
  },
  openGraph: {
    title: 'Monitor de Temporais',
    description: 'Alertas de temporais e clima em tempo real com funcionamento offline.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Monitor de Temporais',
    description: 'Alertas de temporais e clima em tempo real.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="pt-BR" className="dark">
      <head>
        <link rel="apple-touch-icon" href="/icon-192.png" />
      </head>
      <body className="bg-black text-gray-100 antialiased min-h-screen selection:bg-purple-500 selection:text-white" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}


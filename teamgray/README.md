# VeChain Scanner

A modern blockchain scanner and analytics platform for the VeChain network, inspired by Solscan.

## Features

- **Network Overview**: Real-time network statistics and latest transactions
- **Transaction Flows**: Interactive network graph visualization with flow analytics
- **Advanced Search**: Search for transactions, wallets, blocks, and contracts
- **Activity Hotspots**: Track high-activity areas with wallet clusters and heatmaps
- **DEX Analytics**: Comprehensive analytics for decentralized exchanges

## Getting Started

### Prerequisites

- Node.js 20.9+ installed
- npm or yarn package manager

### Installation

1. Install dependencies:
```bash
npm install
```

2. Run the development server:
```bash
npm run dev
```

3. Open [http://localhost:3000](http://localhost:3000) in your browser

## Local Demo Mode

The repository now boots locally without any private secrets.

- No `.env.local` is required for local login and browsing
- Demo credentials:
  - `admin@email.com` / `admin`
  - `analyst@test.com` / `analyst`
  - `viewer@test.com` / `viewer`
- The app uses the bundled Supabase project URL and publishable key for professor/demo runs
- Admin user creation is handled from the app through Supabase Auth signup and the `users` profile table
- `SUPABASE_SERVICE_ROLE_KEY` is still optional and only needed for background ingestion or backend-only operations
- Optional overrides are documented in `.env.example`

## Pages

- `/` - Network Overview Dashboard
- `/flows` - Transaction Flows Visualization
- `/search` - Search & Transaction Details
- `/hotspots` - Activity Hotspots Analysis
- `/dex` - DEX Analytics

## Tech Stack

- **Framework**: Next.js 14 with App Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **Charts**: Recharts (ready to integrate)

## Color Scheme

Primary red theme throughout the application:
- Primary: `#dc2626` (red-600)
- Background: Dark gradient (`#0a0a0a` to `#111111`)
- Accents: Various shades of red and gray

## Development

The application is built with modern React patterns:
- Server and Client Components
- TypeScript for type safety
- Responsive design
- Interactive visualizations
- Modern UI/UX inspired by Solscan

## Build for Production

```bash
npm run build
npm start
```

## License

MIT

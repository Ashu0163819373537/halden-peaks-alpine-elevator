# Halden Peaks Alpine Elevator

A scroll-driven alpine residence tower experience built with React, TypeScript, and Vite.

## Run locally

1. Install Node.js.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Start the development server:

   ```sh
   npm run dev
   ```

4. Open the local URL printed by Vite.

To create a production build, run `npm run build`.

## Project structure

- `src/components/` contains the scene and interface components.
- `src/utils/` contains ride data, animation math, and media caching helpers.
- `src/index.css` contains the application styles.

The experience loads visual media from its configured CDN and image service URLs.

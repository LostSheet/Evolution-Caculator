import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  // GitHub Pages 프로젝트 사이트는 /<저장소 이름>/ 아래에 얹힌다. 빌드에만 건다 —
  // 개발 서버에도 걸면 HMR이 그 경로를 두드려서 고친 것이 화면에 안 올라온다.
  base: command === 'build' ? '/Evolution-Caculator/' : '/',
  plugins: [react()],
  // Pages가 읽는 자리가 docs/다. 이 폴더는 통째로 산출물이다.
  build: { outDir: 'docs' },
  server: { port: process.env.PORT ? Number(process.env.PORT) : undefined },
  test: { environment: 'node', testTimeout: 60000 },
}));

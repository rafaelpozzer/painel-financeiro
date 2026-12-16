// Configuração dos testes (Vitest). Os testes ficam em tests/ e espelham src/.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    globals: true,
  },
});

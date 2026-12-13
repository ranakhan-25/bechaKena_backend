import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "src/generated/**", "scripts/**", "src/database/migrations/**"] },
  ...tseslint.configs.recommended,
);

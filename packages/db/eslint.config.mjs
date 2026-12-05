import tseslint from "typescript-eslint";
export default tseslint.config({ignores:["generated/**"]},...tseslint.configs.recommended);

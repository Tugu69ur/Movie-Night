import { expo } from "@movienight/config/eslint/expo";

export default [...expo, { ignores: [".expo/**", "expo-env.d.ts"] }];

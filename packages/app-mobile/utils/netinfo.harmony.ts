// HarmonyOS implementation of the network-status boundary.
//
// The published @react-native-ohos/netinfo package points `main`/`types` at a
// `lib/` directory that is missing from the tarball, so load its TypeScript
// source directly. It is required rather than imported so tsc doesn't
// type-check the vendor source; the public types come from the stock package.
import type NetInfoDefault from '@react-native-community/netinfo';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const NetInfo: { default: typeof NetInfoDefault } = require('@react-native-ohos/netinfo/src');

export default NetInfo.default;
export type * from '@react-native-community/netinfo';

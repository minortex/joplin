// Platform boundary for network status. Metro resolves `netinfo.harmony.ts` on
// HarmonyOS, where the community package is replaced by its RNOH port.
export { default } from '@react-native-community/netinfo';
export * from '@react-native-community/netinfo';

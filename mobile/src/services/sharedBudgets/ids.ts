import { getRandomBytes } from 'expo-crypto';
import { toBase64Url } from './codec';

/** 96 random bits as 16 characters: unique across phones, short in a QR code. */
export const newShareId = () => toBase64Url(getRandomBytes(12));

import mongoose from 'mongoose';

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function cleanString(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export function parseLimit(value, defaultLimit = 100, maxLimit = 500) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return defaultLimit;
  return Math.min(parsed, maxLimit);
}

export function boundedNumber(value, { min, max, integer = false } = {}) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return null;
  if (integer && !Number.isInteger(number)) return null;
  if (min !== undefined && number < min) return null;
  if (max !== undefined && number > max) return null;
  return number;
}

export function badRequest(res, error) {
  return res.status(400).json({ error });
}

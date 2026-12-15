import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const localesDir = path.resolve(__dirname, '../src/i18n/locales');
const baseLocale = 'en';

function flattenKeys(obj, prefix = '') {
  const result = new Map();
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      for (const [nestedKey, nestedVal] of flattenKeys(value, fullKey)) {
        result.set(nestedKey, nestedVal);
      }
    } else {
      result.set(fullKey, value);
    }
  }
  return result;
}

function main() {
  if (!fs.existsSync(localesDir)) {
    console.error(`Locales directory not found: ${localesDir}`);
    process.exit(1);
  }

  const locales = fs
    .readdirSync(localesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  if (!locales.includes(baseLocale)) {
    console.error(`Base locale "${baseLocale}" not found in ${localesDir}`);
    process.exit(1);
  }

  const otherLocales = locales.filter((loc) => loc !== baseLocale);
  const baseDir = path.join(localesDir, baseLocale);
  const baseFiles = fs
    .readdirSync(baseDir)
    .filter((file) => file.endsWith('.json'))
    .sort();

  let hasErrors = false;

  for (const locale of otherLocales) {
    const targetDir = path.join(localesDir, locale);
    const targetFiles = fs
      .readdirSync(targetDir)
      .filter((file) => file.endsWith('.json'))
      .sort();

    for (const file of baseFiles) {
      if (!targetFiles.includes(file)) {
        console.error(`[${locale}] Missing namespace file: ${file}`);
        hasErrors = true;
      }
    }

    for (const file of targetFiles) {
      if (!baseFiles.includes(file)) {
        console.error(`[${locale}] Extra namespace file not in ${baseLocale}: ${file}`);
        hasErrors = true;
      }
    }

    for (const file of baseFiles) {
      if (!targetFiles.includes(file)) continue;

      const baseJson = JSON.parse(fs.readFileSync(path.join(baseDir, file), 'utf8'));
      const targetJson = JSON.parse(fs.readFileSync(path.join(targetDir, file), 'utf8'));

      const baseMap = flattenKeys(baseJson);
      const targetMap = flattenKeys(targetJson);

      for (const [key, value] of baseMap) {
        if (typeof value !== 'string' || value.trim() === '') {
          console.error(`[${baseLocale}] ${file} -> "${key}" is empty or not a string`);
          hasErrors = true;
        }
        if (!targetMap.has(key)) {
          console.error(`[${locale}] ${file} -> Missing key: "${key}"`);
          hasErrors = true;
        } else {
          const targetValue = targetMap.get(key);
          if (typeof targetValue !== 'string' || targetValue.trim() === '') {
            console.error(`[${locale}] ${file} -> Empty or invalid value for key: "${key}"`);
            hasErrors = true;
          }
        }
      }

      for (const key of targetMap.keys()) {
        if (!baseMap.has(key)) {
          console.error(`[${locale}] ${file} -> Extra key not in ${baseLocale}: "${key}"`);
          hasErrors = true;
        }
      }
    }
  }

  if (hasErrors) {
    console.error('\ni18n check failed. Please fix the discrepancies above.');
    process.exit(1);
  }

  console.log(
    `i18n check passed: ${baseFiles.length} namespaces verified across ${locales.join(', ')}.`
  );
}

main();

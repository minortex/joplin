import { currentLocale, languageCodeOnly } from '../../locale';

// RNOH's Hermes build ships without the Intl API, so `new Intl.Collator` throws
// there. Fall back to a minimal collator built on `String.prototype.localeCompare`
// (which Hermes does provide) when Intl is unavailable.
function fallbackCollator(locale: string) {
	return {
		compare: (a: string, b: string) => a.localeCompare(b, locale, { numeric: true, sensitivity: 'accent' }),
	};
}

function getCollator(locale: string = getCollatorLocale()) {
	if (typeof Intl === 'undefined' || typeof Intl.Collator === 'undefined') {
		return fallbackCollator(locale) as unknown as Intl.Collator;
	}
	return new Intl.Collator(locale, { numeric: true, sensitivity: 'accent' });
}

function getCollatorLocale() {
	const collatorLocale = languageCodeOnly(currentLocale());
	return collatorLocale;
}

export { getCollator, getCollatorLocale };

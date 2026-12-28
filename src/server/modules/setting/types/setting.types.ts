/** A value to store under a key; the caller says whether it is encrypted at rest */
export type SettingEntry = {
	key: string;
	value: string;
	sensitive: boolean;
};

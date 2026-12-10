
interface DatabaseOptions {
	name: string;
}
export type DatabaseOpenOptions = DatabaseOptions;
export type DatabaseCloseOptions = DatabaseOptions;

export type SqlSelectParams = (string|number|boolean)[];

// SQLite driver results are heterogeneous: selectOne returns a single row object,
// selectAll returns an array of row objects, and rows have arbitrary column shapes.
// Callers narrow further via the underlying model entity types.
export type SelectResult = unknown;

interface DatabaseDriver {
	open(options: DatabaseOpenOptions): Promise<void>;
	deleteDatabase(options: DatabaseCloseOptions): Promise<void>;

	selectOne(sql: string, params: SqlSelectParams): Promise<SelectResult>;
	selectAll(sql: string, params: SqlSelectParams): Promise<SelectResult>;

	// May or may not return the output of the command
	// TODO: Make this consistent
	exec(sql: string, params: SqlSelectParams): Promise<void|SelectResult>;

	// Optional: executes several statements that take no parameters in one go.
	// Drivers that pay a high cost per call (for example because they cross a
	// language boundary) implement this to speed up the database migrations that
	// run on the first start.
	execMultiple?(sql: string): Promise<void>;
}

export default DatabaseDriver;

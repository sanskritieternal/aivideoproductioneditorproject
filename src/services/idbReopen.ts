// APP-1039: the browser closes a database connection by itself when a write fails on the disk (a full drive). A connection kept
// after that refuses every later transaction ("The database connection is closing") until the editor is restarted.
// This keeps one connection, forgets it when it closes, and opens a new one when it turns out to be closed already.

export const createReopeningDatabase = (openDatabase: () => Promise<IDBDatabase>) => {
  let opened: Promise<IDBDatabase> | null = null;
  const forget = (connection: Promise<IDBDatabase>) => { if (opened === connection) opened = null; };
  const connect = (): Promise<IDBDatabase> => {
    if (opened) return opened;
    const connection: Promise<IDBDatabase> = openDatabase().then((db) => {
      // Another window upgrading the database must not be held up by this one.
      db.onversionchange = () => { db.close(); forget(connection); };
      db.onclose = () => forget(connection);
      return db;
    });
    opened = connection;
    connection.catch(() => forget(connection));
    return connection;
  };

  /** Starts a transaction and hands it to `use` at once, while it can still take requests. */
  return async <T>(stores: string | string[], mode: IDBTransactionMode, use: (transaction: IDBTransaction) => Promise<T>): Promise<T> => {
    const connection = connect();
    const db = await connection;
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(stores, mode);
    } catch (error) {
      if ((error as { name?: string })?.name !== 'InvalidStateError') throw error;
      forget(connection);
      transaction = (await connect()).transaction(stores, mode);
    }
    return use(transaction);
  };
};

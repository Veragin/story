// for reads the caller can do without: it keeps what it has, or skips the entry, when one fails
export const nullOnFailure = async <T>(promise: Promise<T>): Promise<T | null> => {
    try {
        return await promise;
    } catch {
        return null;
    }
};

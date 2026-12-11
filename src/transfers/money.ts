const SCALE = 4; 

export function toMinorUnits(value: string): bigint {
    const negative = value.startsWith('-');
    const unsigned = negative ? value.slice(1) : value;
    const [intPart, decPart = ''] = unsigned.split('.');

    if (decPart.length > SCALE) {
        throw new Error(`Montant avec le plus de ${SCALE} décimales : ${value}`);
    }

    const units = BigInt(intPart + decPart.padEnd(SCALE, '0'));
    return negative ? -units : units;
}
export const filterKeys = ['location', 'minPrice', 'maxPrice', 'transmission', 'fuelType'];
export const filterLabels = {
  location: 'Governorate',
  minPrice: 'From EGP',
  maxPrice: 'Up to EGP',
  transmission: 'Transmission',
  fuelType: 'Fuel',
};
export function readFilters(params) {
  return Object.fromEntries(filterKeys.map((k) => [k, params.get(k) || '']));
}

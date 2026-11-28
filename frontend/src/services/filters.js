export const filterKeys = [
  'brand',
  'model',
  'minYear',
  'maxYear',
  'bodyType',
  'location',
  'minPrice',
  'maxPrice',
  'transmission',
  'fuelType',
];
export const filterLabels = {
  brand: 'Brand',
  model: 'Model',
  minYear: 'Year from',
  maxYear: 'Year to',
  bodyType: 'Body type',
  location: 'Governorate',
  minPrice: 'From EGP',
  maxPrice: 'Up to EGP',
  transmission: 'Transmission',
  fuelType: 'Fuel',
};
export function readFilters(params) {
  return Object.fromEntries(filterKeys.map((k) => [k, params.get(k) || '']));
}

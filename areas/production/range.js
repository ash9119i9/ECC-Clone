// The finished products: four series, eight sizes and two builds of each. Number, weight and price rise with the size, as in a catalogue.
const KW = ['1.5 kW', '2.2 kW', '3.7 kW', '5.5 kW', '7.5 kW', '11 kW', '15 kW', '22 kW'];
const SIZES = { pump: KW, motor: KW, gear: KW, compressor: KW, valve: ['DN 40', 'DN 50', 'DN 65', 'DN 80', 'DN 100', 'DN 125', 'DN 150', 'DN 200'], fan: ['315 mm', '400 mm', '500 mm', '630 mm', '710 mm', '800 mm', '900 mm', '1000 mm'], boiler: ['100 kg/h', '200 kg/h', '300 kg/h', '500 kg/h', '750 kg/h', '1000 kg/h', '1500 kg/h', '2000 kg/h'] };
export const HSN = { pump: '8413', valve: '8481', motor: '8501', gear: '8483', compressor: '8414', fan: '8414', boiler: '8402' };
export const SERIES = ['RX', 'RM', 'RH', 'RS'], HEAVY = { RX: 0.94, RS: 1, RM: 1.06, RH: 1.16 };
const KG = [34, 42, 56, 74, 98, 132, 176, 240];
// The largest size has only one build. price is a first guess; with the production area the cost estimate decides.
export const productRange = product => SERIES.flatMap(series => KG.flatMap((kg, step) => [0, 1].filter(build => step < 7 || !build).map(build => {
  const weight = Math.round(kg * HEAVY[series] * (build ? 1.1 : 1) * 10) / 10; return { txt: `${product[0].toUpperCase()}${product.slice(1)} ${series}-${step + 1}${build ? 6 : 2}0 ${SIZES[product][step]}`, series, step, build, size: SIZES[product][step], weight, price: Math.round((6000 + weight * 330) / 10) * 10 };
})));

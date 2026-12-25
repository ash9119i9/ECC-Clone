// What is known about the towns of the new plants: post codes and dialling codes are the real ones of the districts, the estates and firms are ordinary words. Names of people by region.
import { pad, addDays } from '../../core/util.js';
// town|pin|dialling code|industrial estates|business place|state|map
const T = `Nashik|422010|0253|MIDC Satpur;MIDC Ambad|MH01|Maharashtra|20.0|73.8
Aurangabad|431136|0240|MIDC Waluj;Chikalthana Industrial Area|MH01|Maharashtra|19.9|75.3
Kolhapur|416122|0231|MIDC Gokul Shirgaon;Shiroli Industrial Area|MH01|Maharashtra|16.7|74.2
Rajkot|360003|0281|Aji GIDC;Metoda GIDC, Kalawad Road|GJ01|Gujarat|22.3|70.8
Vadodara|390010|0265|GIDC Makarpura;Por Ramangamdi Estate|GJ01|Gujarat|22.3|73.2
Coimbatore|641021|0422|SIDCO Industrial Estate, Kurichi;Avinashi Road, Neelambur|TN01|Tamil Nadu|11.0|77.0
Hosur|635126|04344|SIPCOT Phase 1;SIPCOT Phase 2, Bathalapalli|TN01|Tamil Nadu|12.7|77.8
Belgaum|590008|0831|Udyambag Industrial Estate;Machhe Industrial Area|KA01|Karnataka|15.8|74.5
Hubballi|580030|0836|Gokul Road Industrial Estate;Tarihal Industrial Area|KA01|Karnataka|15.4|75.1
Indore|452015|0731|Sanwer Road, Sector C;Pithampur Road, Sector 3|MP01|Madhya Pradesh|22.7|75.9
Faridabad|121003|0129|Sector 25;NIT Industrial Area|HR01|Haryana|28.4|77.3
Ludhiana|141003|0161|Focal Point Phase 5;Industrial Area B|PB01|Punjab|30.9|75.9
Jamshedpur|831004|0657|Adityapur Industrial Area;Gamharia Phase 3|JH01|Jharkhand|22.8|86.2
Howrah|711104|033|Jalan Complex, Domjur;Kona Expressway|WB01|West Bengal|22.6|88.3
Visakhapatnam|530012|0891|Autonagar Block D;Gajuwaka Industrial Estate|AP01|Andhra Pradesh|17.7|83.2
Bhiwandi|421302|02522|Kalher, Agra Road;Mankoli Logistics Park|MH01|Maharashtra|19.3|73.1
Kundli|131028|0130|HSIIDC Industrial Estate;Sector 53, Phase 5|HR01|Haryana|28.9|77.1
Sriperumbudur|602105|044|SIPCOT Industrial Park, Irungattukottai;Pillaipakkam Road|TN01|Tamil Nadu|13.0|79.9
Dankuni|712311|033|Durgapur Expressway;Delhi Road, Dankuni Coal Complex|WB01|West Bengal|22.7|88.3
Jaipur|302013|0141|Vishwakarma Industrial Area, Road 9;Sitapura Industrial Area|RJ01|Rajasthan|26.9|75.8`;
export const PLACES = Object.fromEntries(T.split('\n').map(l => { const [town, pin, std, est, branch, state, lat, lon] = l.split('|'); return [town, { pin, std, estates: est.split(';'), branch, state, lat: +lat, lon: +lon }]; }));
// Names by region: [men, women, family names]. Every second person comes from the town, the others from anywhere.
const N = {
  west: [`Amol Ganesh Sandip Vishal Nitin Santosh Yuvraj Sagar Rohit Swapnil Datta Balaji Hanumant Tanmay Atul Vilas Ramdas Eknath Kishor Umakant`, `Snehal Vaishali Surekha Sonali Archana Megha Rupali Kirti Ujwala Pooja`, `Pawar Shirke Gaikwad Bhosale Salunkhe Chavan Kadam Mohite Deshpande Jogdand Waghmare Kharat Sonawane Borkar Nimbalkar Raut Gholap Ingle Dhumal Lokhande Suryawanshi Barhate Khaire Zope Ahire Bagul`],
  gujarat: [`Jignesh Hitesh Ketan Mehul Paresh Nilesh Kalpesh Dharmesh Bharat Chirag Alpesh Vipul Jayesh Rakesh Mukesh Hardik Dilip Manoj`, `Hetal Jagruti Bhavna Komal Daksha Falguni Nisha Hiral`, `Patel Shah Mehta Parmar Solanki Vaghela Chauhan Dodiya Makwana Rathod Trivedi Joshi Bhatt Dave Panchal Prajapati Gohil Zala Jadeja Vyas Desai Sheth`],
  south: [`Karthik Senthil Murugan Saravanan Rajesh Balakrishnan Venkatesh Prabhu Manikandan Selvam Ramesh Ganesan Arun Vignesh Sathish Kumaran Dinakaran Natarajan Elango Baskar`, `Lakshmi Priya Kavitha Revathi Meena Bhuvaneswari Deepika Vijayalakshmi Geetha Anitha`, `Subramanian Rajendran Krishnan Palanisamy Sundaram Murthy Natarajan Ramasamy Velu Chidambaram Govindan Arumugam Kannan Perumal Swaminathan Ravichandran Duraisamy Loganathan Sekar Annamalai Muthusamy`],
  kannada: [`Basavaraj Manjunath Shivakumar Ravindra Mallikarjun Nagaraj Prakash Siddappa Veeresh Raghavendra Chandrashekhar Girish Somashekhar Iranna Mahantesh Kiran`, `Shobha Roopa Vidya Savitri Asha Pushpa Suma Ashwini`, `Patil Hiremath Kulkarni Desai Angadi Hosamani Naik Gouda Kattimani Badiger Biradar Pujari Shettar Mudhol Nadagouda Koppad Totagi Hegde`],
  north: [`Rajeev Amit Sandeep Pankaj Vivek Deepak Ashok Sunil Naveen Ramesh Harpreet Gurmeet Manpreet Jaspal Lokesh Pradeep Satish Yogendra Dharmendra Anand Vikram Rakesh`, `Neha Ritu Seema Anita Poonam Jyoti Simran Kiran Preeti Renu`, `Sharma Verma Gupta Yadav Singh Chaudhary Malhotra Arora Bansal Mittal Tiwari Mishra Pandey Saxena Rawat Tomar Rathore Meena Kaushik Bhatia Gill Sandhu Dhillon Grewal Saini Jangid Shekhawat Dubey Agarwal Goyal`],
  east: [`Subrata Anirban Debashis Sourav Partha Tapan Biswajit Sudip Kaushik Abhijit Ranjan Santanu Prosenjit Dipankar Uttam Sanjib Bikash Pradip`, `Mousumi Sharmistha Paramita Ananya Rina Tanushree Sutapa Madhumita`, `Banerjee Mukherjee Chatterjee Ghosh Das Dutta Bose Sarkar Mondal Roy Saha Biswas Paul Mahato Singh Prasad Sinha Kumar Majumdar Halder Pal Nandi`],
  telugu: [`Srinivas Venkata Ramana Suresh Nagesh Ravi Mahendra Chandrasekhar Satyanarayana Naveen Prasad Kishore Apparao Koteswara Durga Phani`, `Padma Sridevi Swathi Lavanya Anuradha Madhavi Sirisha`, `Reddy Rao Naidu Raju Varma Chowdary Prasad Babu Gupta Murty Sastry Patnaik Behara Kolli Gollapalli Vemuri Yerra Bodda Pilla Kanakala`],
};
const REGION = { 13: 'west', '06': 'gujarat', 22: 'south', 10: 'kannada', 12: 'north', '07': 'north', 19: 'north', 20: 'north', 34: 'east', 25: 'east', '01': 'telugu' };
for (const x of Object.values(N)) x.forEach((s, i) => { x[i] = s.split(' '); });
const ALL = Object.values(N);
// Towns near the plants, where people come from, and the prefixes of the provident fund offices and of state insurance numbers (invented numbers behind them)
const NEAR = { 13: ['Thane Kalyan Nashik Satara Sangli Jalna Ahmednagar Solapur Latur', 'MH/BD', '33'], '06': ['Morbi Jamnagar Gondal Surendranagar Anand Bharuch Nadiad Junagadh', 'GJ/RJ', '37'], 22: ['Salem Erode Tiruppur Krishnagiri Vellore Madurai Kancheepuram Dharmapuri', 'TN/CB', '56'], 10: ['Dharwad Gadag Bagalkot Vijayapura Haveri Gokak Davangere', 'KN/HB', '55'], 12: ['Dewas Ujjain Dhar Khandwa Ratlam Khargone', 'MP/IN', '18'], '07': ['Palwal Sonipat Panipat Rohtak Ballabhgarh Mathura', 'GN/FB', '13'], 19: ['Jalandhar Khanna Patiala Moga Phagwara', 'PB/LD', '12'], 34: ['Dhanbad Ranchi Chaibasa Bokaro Ghatsila', 'JH/JS', '60'], 25: ['Hooghly Bardhaman Kharagpur Serampore Asansol Uluberia', 'WB/CA', '41'], '01': ['Vizianagaram Srikakulam Anakapalle Kakinada Rajahmundry', 'AP/VP', '70'], 20: ['Ajmer Sikar Tonk Alwar Dausa Kota', 'RJ/JP', '15'] };
export const near = regio => { const [t, pf, esi] = NEAR[regio] || NEAR[13]; return { towns: t.split(' '), pf, esi, men: (N[REGION[regio]] || N.west)[0], women: (N[REGION[regio]] || N.west)[1] }; };
export function person(r, regio) { const own = N[REGION[regio]] || N.west, n = r.chance(0.72) ? own : r.pick(ALL), woman = r.chance(0.17); return { first: r.pick(n[woman ? 1 : 0]), last: r.pick(r.chance(0.9) ? n[2] : own[2]), woman }; }
// The next number of a range that counts inside, for what is written before the transactions run
export function next(db, OBJECT, NRRANGENR = '01', n = 1) { const k = { OBJECT, NRRANGENR }, x = db.one('NRIV', k), v = Number(x.NRLEVEL) + n; db.update('NRIV', k, { NRLEVEL: pad(v, 20) }); return pad(v, x.TONUMBER.length); }
// Days on which somebody works: no Sunday, no national holiday
export const workday = d => { while (new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T00:00:00Z`).getUTCDay() === 0 || /(0126|0815|1002)$/.test(d)) d = addDays(d, 1); return d; };

// Words for the invented firms of the sixteen new plants. Names are put together by region, so a supplier near Ludhiana is called otherwise than one near Hosur.
const w = s => s.trim().split(/\s+/), lines = s => s.trim().split('\n').map(l => l.trim().split('|').map(x => x.trim()));

// town|SAP region|state code of a GSTIN|first four digits of the postal code|dialling code|sales office|part of the country
export const TOWNS = lines(`Pune|13|27|4110|020|WEST|west
Mumbai|13|27|4000|022|WEST|west
Thane|13|27|4006|022|WEST|west
Bhiwandi|13|27|4213|02522|WEST|west
Nashik|13|27|4220|0253|WEST|west
Aurangabad|13|27|4310|0240|WEST|west
Ahmednagar|13|27|4140|0241|WEST|west
Satara|13|27|4150|02162|WEST|west
Kolhapur|13|27|4160|0231|WEST|west
Jalgaon|13|27|4250|0257|WEST|west
Nagpur|13|27|4400|0712|WEST|west
Rajkot|06|24|3600|0281|WEST|gujarat
Ahmedabad|06|24|3800|079|WEST|gujarat
Vadodara|06|24|3900|0265|WEST|gujarat
Surat|06|24|3950|0261|WEST|gujarat
Jamnagar|06|24|3610|0288|WEST|gujarat
Bhavnagar|06|24|3640|0278|WEST|gujarat
Vapi|06|24|3961|0260|WEST|gujarat
Coimbatore|22|33|6410|0422|SOUT|south
Hosur|22|33|6351|04344|SOUT|south
Chennai|22|33|6000|044|SOUT|south
Sriperumbudur|22|33|6021|044|SOUT|south
Salem|22|33|6360|0427|SOUT|south
Erode|22|33|6380|0424|SOUT|south
Madurai|22|33|6250|0452|SOUT|south
Tiruchirappalli|22|33|6200|0431|SOUT|south
Belgaum|10|29|5900|0831|SOUT|west
Hubballi|10|29|5800|0836|SOUT|south
Bengaluru|10|29|5600|080|SOUT|south
Mysuru|10|29|5700|0821|SOUT|south
Tumakuru|10|29|5721|0816|SOUT|south
Hyderabad|36|36|5000|040|SOUT|south
Warangal|36|36|5060|0870|SOUT|south
Visakhapatnam|01|37|5300|0891|SOUT|south
Vijayawada|01|37|5200|0866|SOUT|south
Guntur|01|37|5220|0863|SOUT|south
Kochi|11|32|6820|0484|SOUT|south
Palakkad|11|32|6780|0491|SOUT|south
Indore|12|23|4520|0731|WEST|north
Dewas|12|23|4550|07272|WEST|north
Bhopal|12|23|4620|0755|WEST|north
Gwalior|12|23|4740|0751|NORT|north
Raipur|33|22|4920|0771|NORT|east
Faridabad|07|06|1210|0129|NORT|north
Gurugram|07|06|1220|0124|NORT|north
Kundli|07|06|1310|0130|NORT|north
Panipat|07|06|1321|0180|NORT|north
Rohtak|07|06|1240|01262|NORT|north
Delhi|30|07|1100|011|NORT|north
Noida|24|09|2013|0120|NORT|north
Ghaziabad|24|09|2010|0120|NORT|north
Kanpur|24|09|2080|0512|NORT|north
Agra|24|09|2820|0562|NORT|north
Ludhiana|19|03|1410|0161|NORT|north
Jalandhar|19|03|1440|0181|NORT|north
Batala|19|03|1435|01871|NORT|north
Mohali|19|03|1600|0172|NORT|north
Jaipur|20|08|3020|0141|NORT|north
Jodhpur|20|08|3420|0291|NORT|north
Udaipur|20|08|3130|0294|NORT|north
Bhiwadi|20|08|3010|01493|NORT|north
Jamshedpur|34|20|8310|0657|NORT|east
Ranchi|34|20|8340|0651|NORT|east
Bokaro|34|20|8270|06542|NORT|east
Howrah|25|19|7111|033|NORT|east
Kolkata|25|19|7000|033|NORT|east
Dankuni|25|19|7123|033|NORT|east
Durgapur|25|19|7132|0343|NORT|east
Asansol|25|19|7133|0341|NORT|east
Bhubaneswar|18|21|7510|0674|NORT|east
Rourkela|18|21|7690|0661|NORT|east`).map(([ort, regio, gst, pin, std, office, zone]) => ({ ort, regio, gst, pin, std, office, zone }));

const COMMON = w(`Aakash Aarohi Abhay Abhiman Adarsh Advait Agni Ajanta Akhand Akshay Alankar Amar Amrit Anand Ananya Anmol Anokhi Anurag Aparna Archana Arihant Arjun Arpan Arya Ashoka Atul Avinash Avishkar Balaji Basant Bharati Bhavya Bhumi Brahma Chandan Chetan Chirag
Daksh Darpan Deepak Dev Dhananjay Dharma Dhruv Divya Drishti Ekta Gagan Ganga Gaurav Gauri Girnar Gopal Govind Hari Harsh Himalay Hridaya Indra Ishan Jagat Jai Jeevan Jivan Jyoti Kalash Kalyan Kamal Karan Kartik Kaveri Kiran Komal Krishna Kuber Kumar Lalit
Laxmi Lotus Madhav Mahalaxmi Mangal Manisha Mayank Megha Milan Mitra Mohan Moti Nandan Naman Naveen Navyug Neel Neha Nikita Nilesh Niraj Nitya Pankaj Paras Pavan Pooja Prakash Pragati Prabhu Pranav Prem Priti Punit Radha Rajat Rakesh Ratna Ravindra Rishi Roshan
Rudra Sagar Sahil Sai Samrat Sanjay Santosh Sarita Shakti Shanti Shiv Shubham Shyam Siddhi Smita Sona Subham Sudhir Sujata Suman Sundar Sunrise Surabhi Suraj Surya Swapnil Swarna Tarang Tejas Trishul Uday Unnati Usha Utkarsh Vandana Varun Vasant Vibha Vijay
Vikas Vikram Vimal Vinay Vishal Vishnu Vivek Yash Yogesh Zenith`);
const LOCAL = {
  west: w(`Ajinkya Ambabai Ashtavinayak Bhairavnath Bhimashankar Chakradhar Devrai Dnyaneshwari Durva Ganraj Godavari Hirkani Jotiba Jijau Kadambari Kalbhairav Kokan Mahalsa Malvan Mayureshwar Moreshwar Nandini Panhala Pratapgad Raigad Rajgad Sahyog Sangram Shivraj Shivsagar Siddhivinayak Sinhagad Swarajya Tuljai Vaidehi Vitthal Warana Yashwant`),
  gujarat: w(`Ambaji Bahuchar Bhadresh Bhagwati Chamunda Dhanlaxmi Dwarkesh Gayatri Girdhar Gokulesh Harikrupa Hitesh Jalaram Jignesh Kanaiya Khodiyar Khodal Mahakali Maruti Mehul Momai Nilkanth Paresh Patidar Prajapati Radhe Ramdev Ranchhod Rathod Saurashtra Shreeji Somnath Swaminarayan Umiya Vachhraj Varahi Vihat Yogi`),
  south: w(`Annamalai Annapoorna Aruna Arunachala Ayyappa Bhagyalakshmi Bhuvaneswari Chamundeshwari Cheran Chola Devi Dhanalakshmi Elango Ganapathy Gomathi Guhan Hoysala Ilango Jayalakshmi Kaliswari Kamakshi Kanagavel Kaveriamma Kongu Kumaran Lakshmipathi Manjunatha Mariamman Meenakshi Murugan Nachiappa Nandhini Padmavathi Palani Pandian Parameswari Pothigai Raghavendra Rajarajeswari Sakthi Saravana Senthil Shanmuga Sivakami Subramania Thirumalai Thirumurugan Valli Vasavi Vel Velavan Venkatesh Vetrivel Vigneswara Yelagiri`),
  north: w(`Amarjot Aulakh Baba Balwant Bhagat Bhupindra Chandigarh Dasmesh Deol Dhiman Fateh Gurmeet Gurnam Guru Harbans Hargobind Harjit Jagjit Jaspal Jawahar Kailash Khalsa Kohinoor Lakhan Malwa Mansarovar Nanak Navrattan Nirankari Panchsheel Param Parkash Punjab Ranjit Ranbir Sarvottam Satguru Satluj Shivalik Sohan Sukhmani Sutlej Taj Tirath Vaishno Veer Yamuna`),
  east: w(`Adyama Annapurna Asansol Bangasree Basundhara Bimala Biswakarma Chandimata Damodar Debdoot Durga Eastern Gitanjali Hooghly Indrani Jagadhatri Jagannath Joyguru Kalimata Kalpana Konark Loknath Mahamaya Manasa Matri Matrubhumi Mukherjee Nabadiganta Nilachal Purba Rabindra Ramkrishna Rupnarayan Sarada Saroj Shibani Sreema Subarnarekha Suchitra Swastika Tarama Utkal Vidyasagar`),
};
const FAMILY = {
  west: w(`Agarkar Athavale Bagul Barve Bhalerao Bhole Borkar Chavan Dabholkar Deshmukh Deshpande Dhumal Gaikwad Gawade Ghorpade Gupte Hande Ingle Jagdale Joglekar Kadam Kakade Kamble Kanade Karandikar Kashikar Khandekar Kolhe Kothari Landge Lokhande Londhe Mokashi Nikam Nimbalkar Pansare Patankar Phalke Pisal Potdar Raut Salunkhe Sathaye Sawant Shitole Suryawanshi Tapkir Thorat Tilekar Waghmare Yadav`),
  gujarat: w(`Bhalodia Bhatt Chauhan Chokshi Dalal Desai Dholakia Gajjar Gandhi Ghelani Hirani Jani Jhaveri Kachhadia Kapadia Kanani Lakhani Makwana Mehta Mistry Modi Panchal Pandya Parekh Parmar Patel Raval Savani Shah Sheth Solanki Soni Tank Thakkar Trivedi Vaghasiya Vekaria Vora Vyas Zaveri`),
  south: w(`Achary Appaswamy Balasubramanian Chandrasekaran Chettiar Devaraj Gopalan Gounder Govindaraju Hegde Jayaraman Kamath Karunakaran Krishnaswamy Lakshmanan Mudaliar Muthusamy Naidu Narayanan Natarajan Palaniswamy Perumal Pillai Prabhakar Raghunathan Rajagopal Ramachandra Ramaswamy Ranganathan Reddy Sankaran Selvaraj Shetty Sivaraman Sundaram Thangavel Varadarajan Veerappan Venkatraman Viswanathan`),
  north: w(`Ahuja Anand Arora Bansal Bedi Bhalla Bhatia Chadha Chawla Chopra Dhawan Dhingra Garg Gill Goel Grover Gulati Gupta Jain Kapoor Khanna Kohli Luthra Maheshwari Malhotra Mittal Narang Oberoi Puri Rastogi Sachdeva Saini Saxena Sehgal Sethi Sharma Singhal Sodhi Sood Tandon Tiwari Tyagi Uppal Verma Wadhwa`),
  east: w(`Adhikari Agarwal Bagchi Bakshi Banerjee Basak Basu Bhattacharya Biswas Bose Chakraborty Chatterjee Choudhury Das Datta Dey Dutta Ganguly Ghosh Guha Haldar Jha Kar Kundu Lahiri Mahato Maity Majumdar Mandal Mishra Mitra Mohanty Mondal Nandi Pal Panda Patnaik Pradhan Roy Saha Samanta Sahoo Sanyal Sarkar Sen Sengupta Sinha Tripathy`),
};
const BEFORE = ['Shree', 'Shri', 'Sri', 'New', 'Jai', 'Om', 'Maa', 'Super', 'National', 'Modern', 'Universal', 'Royal', 'Perfect', 'Supreme', 'Prime', 'Apex', 'Unique', 'Global'];
/* Makes names that are not taken. used: a set of all names there are.
   name(r, zone, trade, ending) -> 'Ganraj Forgings Pvt Ltd'. No two firms have the same first part and the same trade, unless somebody wants it. */
export function namer(used) {
  const pairs = new Set(), often = new Map(); for (const n of used) pairs.add(key(n));
  const first = (r, zone) => { const z = LOCAL[zone] || LOCAL.north, f = FAMILY[zone] || FAMILY.north, L = 'ABCDGHJKLMNPRSTV';
    return r.weighted([[() => r.pick(COMMON), 26], [() => r.pick(z), 17], [() => r.pick(f), 25], [() => `${r.pick(BEFORE)} ${r.pick(r.chance(0.5) ? COMMON : z)}`, 14], [() => { const a = r.pick(L), b = r.pick(L); return r.chance(0.5) ? `${a}. ${b}.` : `${a}.${b}.`; }, 10], [() => `${r.pick(COMMON)} ${r.pick(f)}`, 4], [() => `${r.pick(f)} & Sons`, 2], [() => `${r.pick(f)} Brothers`, 2]])(); };
  return (r, zone, trade, ending = '', max = 35) => {
    if (/^(Industries|Enterprises|Corporation)$/.test(ending) && /(Traders|Trading|Co|Corporation|Company|Mart|House|Centre|Center|Agencies|Mill|Mills|Works|Stores|Stockists|Distributors|Syndicate|Makers|Workshop|Marketing|Services|Engineers|Service|Foundry|Founders|Industries)$/.test(trade) || ending === '& Co' && /Co|Company$/.test(trade)) ending = '';
    for (let n = 0; ; n++) { const a = first(r, zone), whole = `${a} ${trade}`.replace(/\s+/g, ' '), end = ending && whole.length + 1 + ending.length <= max && !(/Sons|Brothers/.test(a) && /& Co|Sons/.test(ending)) ? ' ' + ending : '', t = whole + end, k = key(whole); if (t.length > max || used.has(t) || pairs.has(k) || (often.get(a) || 0) > 5 + n / 50) continue; used.add(t); pairs.add(k); often.set(a, (often.get(a) || 0) + 1); return t; }
  };
}
const key = n => n.toLowerCase().replace(/\b(pvt|private|ltd|limited|p|llp|co|company|industries|enterprises|corporation|traders|agencies)\b\.?/g, '').replace(/[^a-z]/g, '');

export const ENDINGS = [['Pvt Ltd', 30], ['Industries', 9], ['Enterprises', 10], ['& Co', 7], ['LLP', 7], ['Corporation', 4], ['', 33]];
// Industrial estates by region. State corporations have their own names for them.
const ESTATES = { 13: ['MIDC', 'MIDC Phase II', 'MIDC Area', 'Additional MIDC'], '06': ['GIDC', 'GIDC Phase II', 'GIDC Estate'], 22: ['SIDCO Estate', 'SIPCOT Phase I', 'SIPCOT Phase II'], 10: ['KIADB Estate', 'KIADB Phase II', 'KSSIDC Estate'], 36: ['IDA Phase III', 'IDA'], '01': ['APIIC Estate', 'Autonagar'], 11: ['KINFRA Park', 'SIDCO Estate'], 12: ['Sector C', 'Sector D, Indl Area'], '07': ['HSIIDC Sector 6', 'HSIIDC Phase IV', 'Sector 24'], 19: ['Focal Point Phase V', 'Focal Point', 'Industrial Area B'], 20: ['RIICO Area', 'RIICO Phase II'], 24: ['UPSIDC Site IV', 'Site C'], 25: ['Jalan Complex', 'Industrial Growth Centre'], 34: ['Adityapur Phase II', 'Industrial Area'], 30: ['Okhla Phase I', 'Naraina Phase II', 'Mayapuri Phase I'], 18: ['Mancheswar Estate', 'Civil Township'], 33: ['Urla Growth Centre'] };
const ROADS = w('Station_Road Ring_Road Link_Road Market_Yard_Road Udyog_Nagar Industrial_Estate Bypass_Road Old_Highway Mill_Road Transport_Nagar Service_Road Foundry_Road Canal_Road Lake_Road College_Road Temple_Road Gandhi_Road Nehru_Nagar').map(x => x.replace(/_/g, ' '));
export function address(r, t, pad) {
  const no = r.pick([() => `${r.pick(['Plot', 'Gala', 'Shed', 'Unit', 'Block', 'Survey No', 'Gat No', 'Door No', 'SF No'])} ${r.pick(['', '', 'A-', 'B-', 'C-', 'E-', 'W-'])}${r.int(1, 480)}`, () => `${r.int(1, 390)}/${r.int(1, 24)}`, () => `No ${r.int(1, 260)}`])();
  return { street: `${no}${r.chance(0.8) ? ',' : ''} ${r.chance(0.5) ? r.pick(ESTATES[t.regio] || ROADS) : r.pick(ROADS)}`.slice(0, 35), pin: t.pin.slice(0, 4) + pad(r.int(1, 99), 2), tel: `${t.std} 1${pad(r.int(0, 999999), 6)}` };
}
// The invented banks, as in setup/master.js
export const BANKS = [['NVDB', 'Navodit Bank'], ['SRYJ', 'Suryajyoti Bank'], ['MLCB', 'Malhar Cooperative Bank'], ['PRGN', 'Pragatik Bank'], ['VKSB', 'Vikasini Bank'], ['ANCH', 'Anchal Grameen Bank'], ['TRNG', 'Tarang Commercial Bank'], ['UDGM', 'Udgam Merchant Bank']];

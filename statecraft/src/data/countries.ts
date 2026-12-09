/**
 * Starting data for January 2026.
 * Figures are approximate: population (millions), nominal GDP (USD billions, 2026 IMF-style projection),
 * real growth (% per year), general government debt (% of GDP), military spending (% of GDP),
 * active troops (thousands), government type, net oil/gas exporter flag, nuclear warheads.
 * Compiled from public sources (IMF WEO, World Bank, UN WPP, SIPRI, IISS) as known in mid-2026.
 * Gov: D = democracy, H = hybrid regime, A = authoritarian, M = absolute monarchy.
 * Regions: NA, CA (Central America & Caribbean), SA, WE, EE, ME, NAF, SSA, CAS, SAS, EAS, SEA, OCE.
 */
export interface CountryDef {
  iso3: string; num: string; iso2: string; name: string; capital: string; region: string;
  pop: number; gdp: number; growth: number; debt: number; mil: number; troops: number;
  gov: 'D' | 'H' | 'A' | 'M'; oil: boolean; nukes: number;
}

// iso3|num|iso2|name|capital|region|pop|gdp|growth|debt|mil|troops|gov|oil|nukes
const RAW = `
USA|840|US|United States|Washington, D.C.|NA|349|31800|2.1|125|3.4|1330|D|1|5177
CAN|124|CA|Canada|Ottawa|NA|40.1|2420|1.5|110|2.0|68|D|1|0
MEX|484|MX|Mexico|Mexico City|NA|133|1970|1.5|59|0.7|220|H|1|0
GTM|320|GT|Guatemala|Guatemala City|CA|18.7|120|3.8|27|0.4|18|H|0|0
BLZ|084|BZ|Belize|Belmopan|CA|0.42|3.5|2.5|60|1.0|1.5|D|0|0
SLV|222|SV|El Salvador|San Salvador|CA|6.4|38|2.5|85|1.3|25|H|0|0
HND|340|HN|Honduras|Tegucigalpa|CA|11|42|3.5|45|1.5|15|H|0|0
NIC|558|NI|Nicaragua|Managua|CA|7.1|20|3.0|40|0.6|12|A|0|0
CRI|188|CR|Costa Rica|San José|CA|5.2|105|3.5|60|0|0|D|0|0
PAN|591|PA|Panama|Panama City|CA|4.6|95|4.0|63|0|0|D|0|0
CUB|192|CU|Cuba|Havana|CA|10.9|80|-1.0|100|3.0|50|A|0|0
JAM|388|JM|Jamaica|Kingston|CA|2.8|22|1.5|68|1.4|6|D|0|0
HTI|332|HT|Haiti|Port-au-Prince|CA|12|27|1.0|20|0.2|1|H|0|0
DOM|214|DO|Dominican Republic|Santo Domingo|CA|11.5|135|4.0|60|0.7|56|D|0|0
BHS|044|BS|Bahamas|Nassau|CA|0.41|17|1.7|80|0.7|1.5|D|0|0
TTO|780|TT|Trinidad and Tobago|Port of Spain|CA|1.5|27|2.0|60|1.0|5|D|1|0
BRB|052|BB|Barbados|Bridgetown|CA|0.28|7|2.5|105|0.7|0.6|D|0|0
ATG|028|AG|Antigua and Barbuda|St. John's|CA|0.094|2.4|2.5|75|0.6|0.2|D|0|0
DMA|212|DM|Dominica|Roseau|CA|0.067|0.7|4.0|105|0|0|D|0|0
GRD|308|GD|Grenada|St. George's|CA|0.12|1.4|3.5|70|0|0|D|0|0
KNA|659|KN|Saint Kitts and Nevis|Basseterre|CA|0.047|1.2|1.5|55|0.5|0.3|D|0|0
LCA|662|LC|Saint Lucia|Castries|CA|0.18|2.7|2.0|72|0|0|D|0|0
VCT|670|VC|Saint Vincent and the Grenadines|Kingstown|CA|0.10|1.2|3.0|85|0|0|D|0|0
COL|170|CO|Colombia|Bogotá|SA|53.5|430|2.5|62|3.0|290|D|1|0
VEN|862|VE|Venezuela|Caracas|SA|29|80|0.5|160|1.0|120|A|1|0
GUY|328|GY|Guyana|Georgetown|SA|0.83|30|15.0|25|1.0|3.4|D|1|0
SUR|740|SR|Suriname|Paramaribo|SA|0.64|5|3.0|90|0.8|2|D|1|0
ECU|218|EC|Ecuador|Quito|SA|18.3|130|1.5|55|2.0|40|D|1|0
PER|604|PE|Peru|Lima|SA|35|320|2.8|34|1.1|80|H|0|0
BRA|076|BR|Brazil|Brasília|SA|213|2300|1.9|92|1.1|370|D|1|0
BOL|068|BO|Bolivia|Sucre|SA|12.6|55|1.0|95|1.3|34|H|1|0
PRY|600|PY|Paraguay|Asunción|SA|7|48|3.5|41|1.0|14|D|0|0
URY|858|UY|Uruguay|Montevideo|SA|3.4|85|2.5|65|1.9|22|D|0|0
ARG|032|AR|Argentina|Buenos Aires|SA|46|680|4.5|75|0.6|72|D|1|0
CHL|152|CL|Chile|Santiago|SA|19.9|370|2.0|43|1.6|70|D|0|0
GBR|826|GB|United Kingdom|London|WE|70|4230|1.3|103|2.4|140|D|1|225
IRL|372|IE|Ireland|Dublin|WE|5.4|710|1.3|36|0.2|8|D|0|0
FRA|250|FR|France|Paris|WE|66.7|3360|0.9|116|2.1|200|D|0|290
DEU|276|DE|Germany|Berlin|WE|84|5330|0.9|64|2.4|182|D|0|0
NLD|528|NL|Netherlands|Amsterdam|WE|18.1|1370|1.2|44|2.2|34|D|0|0
BEL|056|BE|Belgium|Brussels|WE|11.9|740|1.0|107|1.3|25|D|0|0
LUX|442|LU|Luxembourg|Luxembourg|WE|0.68|100|1.5|26|0.6|1|D|0|0
CHE|756|CH|Switzerland|Bern|WE|9.1|1050|1.3|37|0.7|20|D|0|0
AUT|040|AT|Austria|Vienna|WE|9.2|570|0.8|82|0.9|22|D|0|0
LIE|438|LI|Liechtenstein|Vaduz|WE|0.04|8|1.5|0|0|0|D|0|0
MCO|492|MC|Monaco|Monaco|WE|0.039|10|1.5|0|0|0.3|D|0|0
AND|020|AD|Andorra|Andorra la Vella|WE|0.082|4.3|1.5|37|0|0|D|0|0
ESP|724|ES|Spain|Madrid|WE|49|1890|2.0|101|2.0|120|D|0|0
PRT|620|PT|Portugal|Lisbon|WE|10.7|330|2.2|90|1.6|26|D|0|0
ITA|380|IT|Italy|Rome|WE|59|2550|0.8|137|1.6|165|D|0|0
SMR|674|SM|San Marino|San Marino|WE|0.034|2.2|1.0|65|0|0|D|0|0
VAT|336|VA|Vatican City|Vatican City|WE|0.0008|0.4|0|0|0|0.1|M|0|0
MLT|470|MT|Malta|Valletta|WE|0.55|28|4.0|47|0.5|1.7|D|0|0
GRC|300|GR|Greece|Athens|WE|10.3|280|2.0|145|3.1|130|D|0|0
CYP|196|CY|Cyprus|Nicosia|WE|1.37|40|2.8|60|1.8|12|D|0|0
ISL|352|IS|Iceland|Reykjavík|WE|0.40|38|2.0|62|0|0|D|0|0
NOR|578|NO|Norway|Oslo|WE|5.6|530|1.4|42|2.2|25|D|1|0
SWE|752|SE|Sweden|Stockholm|WE|10.6|680|1.9|33|2.4|25|D|0|0
FIN|246|FI|Finland|Helsinki|WE|5.6|320|1.3|85|2.4|24|D|0|0
DNK|208|DK|Denmark|Copenhagen|WE|6|460|1.8|30|3.2|15|D|0|0
EST|233|EE|Estonia|Tallinn|EE|1.37|45|2.0|26|3.5|7|D|0|0
LVA|428|LV|Latvia|Riga|EE|1.85|48|2.0|47|3.5|8|D|0|0
LTU|440|LT|Lithuania|Vilnius|EE|2.9|95|2.5|40|4.0|23|D|0|0
POL|616|PL|Poland|Warsaw|EE|38|1100|3.1|60|4.5|200|D|0|0
CZE|203|CZ|Czechia|Prague|EE|10.9|380|2.0|45|2.0|25|D|0|0
SVK|703|SK|Slovakia|Bratislava|EE|5.4|150|1.5|62|2.0|13|D|0|0
HUN|348|HU|Hungary|Budapest|EE|9.5|260|2.0|74|2.1|32|H|0|0
SVN|705|SI|Slovenia|Ljubljana|EE|2.1|78|2.0|66|1.4|6|D|0|0
HRV|191|HR|Croatia|Zagreb|EE|3.8|100|2.8|58|1.8|15|D|0|0
BIH|070|BA|Bosnia and Herzegovina|Sarajevo|EE|3.1|32|2.5|30|0.8|10|H|0|0
SRB|688|RS|Serbia|Belgrade|EE|6.6|100|3.5|47|2.3|28|H|0|0
MNE|499|ME|Montenegro|Podgorica|EE|0.62|9|3.0|60|1.6|2|D|0|0
XKX|-99|XK|Kosovo|Pristina|EE|1.6|12|4.0|18|1.0|3|D|0|0
ALB|008|AL|Albania|Tirana|EE|2.7|30|3.5|55|1.8|7|D|0|0
MKD|807|MK|North Macedonia|Skopje|EE|1.8|18|3.0|55|1.8|8|D|0|0
BGR|100|BG|Bulgaria|Sofia|EE|6.4|130|2.7|30|2.2|30|D|0|0
ROU|642|RO|Romania|Bucharest|EE|19|420|1.4|60|2.3|70|D|1|0
MDA|498|MD|Moldova|Chișinău|EE|2.4|20|2.5|38|0.6|5|D|0|0
UKR|804|UA|Ukraine|Kyiv|EE|38|200|2.0|100|30|900|H|0|0
BLR|112|BY|Belarus|Minsk|EE|9.1|80|1.5|40|1.5|60|A|0|0
RUS|643|RU|Russia|Moscow|EE|144|2500|1.0|23|6.3|1320|A|1|5459
GEO|268|GE|Georgia|Tbilisi|CAS|3.7|38|6.0|37|1.7|21|H|0|0
ARM|051|AM|Armenia|Yerevan|CAS|3|28|5.0|50|4.5|45|D|0|0
AZE|031|AZ|Azerbaijan|Baku|CAS|10.3|78|2.5|20|5.0|65|A|1|0
KAZ|398|KZ|Kazakhstan|Astana|CAS|20.5|300|4.5|25|1.0|40|A|1|0
UZB|860|UZ|Uzbekistan|Tashkent|CAS|37.5|130|6.0|33|2.5|48|A|0|0
TKM|795|TM|Turkmenistan|Ashgabat|CAS|7.5|85|3.0|5|1.5|36|A|1|0
KGZ|417|KG|Kyrgyzstan|Bishkek|CAS|7.3|20|6.0|40|2.0|11|A|0|0
TJK|762|TJ|Tajikistan|Dushanbe|CAS|10.8|17|7.0|30|1.2|9|A|0|0
TUR|792|TR|Turkey|Ankara|ME|87|1600|3.7|25|1.9|355|H|0|0
SYR|760|SY|Syria|Damascus|ME|25.6|25|1.0|100|3.0|100|A|1|0
LBN|422|LB|Lebanon|Beirut|ME|5.8|28|4.0|165|3.0|60|H|0|0
ISR|376|IL|Israel|Jerusalem|ME|10.1|610|3.9|69|8.0|170|D|0|90
PSE|275|PS|Palestine|Ramallah|ME|5.5|15|3.0|40|0|0|H|0|0
JOR|400|JO|Jordan|Amman|ME|11.6|57|2.7|90|4.5|100|H|0|0
IRQ|368|IQ|Iraq|Baghdad|ME|47.5|270|2.0|55|3.5|190|H|1|0
IRN|364|IR|Iran|Tehran|ME|93|350|-1.0|35|2.0|610|A|1|0
SAU|682|SA|Saudi Arabia|Riyadh|ME|34.5|1130|4.0|32|7.0|257|M|1|0
KWT|414|KW|Kuwait|Kuwait City|ME|5|160|3.0|10|5.0|17|M|1|0
BHR|048|BH|Bahrain|Manama|ME|1.6|48|3.0|130|3.5|8|M|1|0
QAT|634|QA|Qatar|Doha|ME|3.1|230|6.0|40|4.0|17|M|1|0
ARE|784|AE|United Arab Emirates|Abu Dhabi|ME|11.3|580|5.0|30|5.0|63|M|1|0
OMN|512|OM|Oman|Muscat|ME|5.4|110|3.5|35|5.6|42|M|1|0
YEM|887|YE|Yemen|Sana'a|ME|42|18|-1.0|70|4.0|40|A|1|0
EGY|818|EG|Egypt|Cairo|NAF|120|400|4.5|85|1.1|440|A|1|0
LBY|434|LY|Libya|Tripoli|NAF|7.4|50|4.0|50|2.0|30|A|1|0
TUN|788|TN|Tunisia|Tunis|NAF|12.4|58|1.5|82|2.4|36|H|0|0
DZA|012|DZ|Algeria|Algiers|NAF|48|280|3.0|60|8.0|140|A|1|0
MAR|504|MA|Morocco|Rabat|NAF|38.5|180|3.8|68|4.0|195|H|0|0
MRT|478|MR|Mauritania|Nouakchott|SSA|5.3|12|4.5|45|2.5|16|H|0|0
SDN|729|SD|Sudan|Khartoum|SSA|52|30|2.0|150|5.0|100|A|1|0
SSD|728|SS|South Sudan|Juba|SSA|12|5|0|70|3.0|53|A|1|0
ETH|231|ET|Ethiopia|Addis Ababa|SSA|135|120|7.0|40|1.0|160|A|0|0
ERI|232|ER|Eritrea|Asmara|SSA|3.6|2.5|3.0|160|10|200|A|0|0
DJI|262|DJ|Djibouti|Djibouti|SSA|1.2|4.5|5.0|70|3.0|10|A|0|0
SOM|706|SO|Somalia|Mogadishu|SSA|19.6|13|4.0|40|2.0|20|H|0|0
KEN|404|KE|Kenya|Nairobi|SSA|58|140|5.0|70|1.0|24|H|0|0
UGA|800|UG|Uganda|Kampala|SSA|52|65|6.5|50|2.0|45|A|0|0
TZA|834|TZ|Tanzania|Dodoma|SSA|72|90|6.0|47|1.0|27|H|0|0
RWA|646|RW|Rwanda|Kigali|SSA|14.5|15|7.0|75|1.5|33|A|0|0
BDI|108|BI|Burundi|Gitega|SSA|14.4|4|3.5|70|2.0|30|A|0|0
COD|180|CD|DR Congo|Kinshasa|SSA|115|80|5.0|15|1.0|135|A|1|0
COG|178|CG|Republic of the Congo|Brazzaville|SSA|6.5|16|3.5|95|1.5|10|A|1|0
CAF|140|CF|Central African Republic|Bangui|SSA|5.5|3|3.0|55|1.5|9|A|0|0
CMR|120|CM|Cameroon|Yaoundé|SSA|30|57|4.0|42|1.0|25|A|1|0
TCD|148|TD|Chad|N'Djamena|SSA|21|20|3.5|40|3.0|35|A|1|0
NER|562|NE|Niger|Niamey|SSA|28|22|6.5|50|2.5|33|A|1|0
NGA|566|NG|Nigeria|Abuja|SSA|237|285|4.0|52|0.6|145|H|1|0
BEN|204|BJ|Benin|Porto-Novo|SSA|14.8|25|6.5|52|0.8|12|H|0|0
TGO|768|TG|Togo|Lomé|SSA|9.7|11|5.5|70|2.0|12|A|0|0
GHA|288|GH|Ghana|Accra|SSA|35|95|4.5|70|0.4|16|D|1|0
CIV|384|CI|Côte d'Ivoire|Yamoussoukro|SSA|33|100|6.4|58|1.0|27|H|1|0
BFA|854|BF|Burkina Faso|Ouagadougou|SSA|24|25|4.5|55|4.5|30|A|0|0
MLI|466|ML|Mali|Bamako|SSA|25|27|4.5|55|4.0|40|A|0|0
SEN|686|SN|Senegal|Dakar|SSA|19|38|6.0|110|1.5|14|D|1|0
GMB|270|GM|Gambia|Banjul|SSA|2.8|2.8|5.0|70|0.8|1|H|0|0
GNB|624|GW|Guinea-Bissau|Bissau|SSA|2.2|2.3|5.0|80|1.5|4|H|0|0
GIN|324|GN|Guinea|Conakry|SSA|15|28|6.0|40|1.5|10|A|0|0
SLE|694|SL|Sierra Leone|Freetown|SSA|8.8|8|4.5|50|0.6|9|H|0|0
LBR|430|LR|Liberia|Monrovia|SSA|5.7|5|5.0|55|0.6|2|D|0|0
CPV|132|CV|Cabo Verde|Praia|SSA|0.53|3|4.5|110|0.5|1|D|0|0
STP|678|ST|São Tomé and Príncipe|São Tomé|SSA|0.24|0.8|3.0|60|0.5|0.3|D|0|0
GNQ|226|GQ|Equatorial Guinea|Malabo|SSA|1.9|13|-1.0|40|1.0|1.5|A|1|0
GAB|266|GA|Gabon|Libreville|SSA|2.6|22|2.5|70|1.5|5|A|1|0
AGO|024|AO|Angola|Luanda|SSA|40|115|2.5|60|1.3|107|A|1|0
ZMB|894|ZM|Zambia|Lusaka|SSA|22|30|6.0|100|1.2|15|D|0|0
MWI|454|MW|Malawi|Lilongwe|SSA|22|10|2.0|85|0.8|11|D|0|0
MOZ|508|MZ|Mozambique|Maputo|SSA|36|24|3.0|95|1.2|11|H|1|0
ZWE|716|ZW|Zimbabwe|Harare|SSA|17|45|4.0|60|0.5|29|A|0|0
NAM|516|NA|Namibia|Windhoek|SSA|3.1|14|3.5|66|2.8|10|D|0|0
BWA|072|BW|Botswana|Gaborone|SSA|2.6|20|3.0|30|2.5|9|D|0|0
ZAF|710|ZA|South Africa|Pretoria|SSA|65|440|1.2|78|0.7|70|D|0|0
LSO|426|LS|Lesotho|Maseru|SSA|2.4|2.5|1.0|60|1.5|2|D|0|0
SWZ|748|SZ|Eswatini|Mbabane|SSA|1.25|5|4.0|40|1.5|3|M|0|0
MDG|450|MG|Madagascar|Antananarivo|SSA|33|18|4.5|55|0.6|13|H|0|0
COM|174|KM|Comoros|Moroni|SSA|0.9|1.6|3.5|35|0|0.5|H|0|0
MUS|480|MU|Mauritius|Port Louis|SSA|1.26|16|3.5|85|0.2|0|D|0|0
SYC|690|SC|Seychelles|Victoria|SSA|0.13|2.2|3.5|60|1.3|0.4|D|0|0
AFG|004|AF|Afghanistan|Kabul|SAS|44|17|2.0|5|3.0|150|A|0|0
PAK|586|PK|Pakistan|Islamabad|SAS|258|410|3.6|70|2.6|660|H|0|170
IND|356|IN|India|New Delhi|SAS|1470|4500|6.4|81|2.3|1475|D|0|180
NPL|524|NP|Nepal|Kathmandu|SAS|30|47|4.5|45|1.0|95|H|0|0
BTN|064|BT|Bhutan|Thimphu|SAS|0.79|3.5|7.0|115|0|8|D|0|0
BGD|050|BD|Bangladesh|Dhaka|SAS|177|490|4.9|40|1.0|165|H|0|0
LKA|144|LK|Sri Lanka|Sri Jayawardenepura Kotte|SAS|23|100|3.5|100|1.5|200|D|0|0
MDV|462|MV|Maldives|Malé|SAS|0.53|8|4.0|120|1.0|4|H|0|0
CHN|156|CN|China|Beijing|EAS|1405|20650|4.2|96|1.7|2035|A|0|600
TWN|158|TW|Taiwan|Taipei|EAS|23.3|880|2.1|28|3.0|170|D|0|0
JPN|392|JP|Japan|Tokyo|EAS|123|4460|0.6|230|1.4|247|D|0|0
KOR|410|KR|South Korea|Seoul|EAS|51.6|1930|1.8|55|2.6|500|D|0|0
PRK|408|KP|North Korea|Pyongyang|EAS|26.5|30|2.0|50|20|1280|A|0|50
MNG|496|MN|Mongolia|Ulaanbaatar|EAS|3.5|24|6.0|45|0.8|10|D|0|0
VNM|704|VN|Vietnam|Hanoi|SEA|102|520|6.0|35|2.2|450|A|1|0
LAO|418|LA|Laos|Vientiane|SEA|7.9|16|4.0|115|0.2|29|A|0|0
KHM|116|KH|Cambodia|Phnom Penh|SEA|18|50|4.5|30|2.0|124|A|0|0
THA|764|TH|Thailand|Bangkok|SEA|72|570|1.6|65|1.2|360|H|0|0
MMR|104|MM|Myanmar|Naypyidaw|SEA|55|70|1.5|60|4.0|150|A|1|0
MYS|458|MY|Malaysia|Kuala Lumpur|SEA|36|470|4.0|69|0.9|113|D|1|0
SGP|702|SG|Singapore|Singapore|SEA|6.1|590|1.8|175|2.8|51|H|0|0
IDN|360|ID|Indonesia|Jakarta|SEA|287|1500|4.9|41|0.7|400|D|1|0
BRN|096|BN|Brunei|Bandar Seri Begawan|SEA|0.46|16|2.5|3|2.5|7|M|1|0
PHL|608|PH|Philippines|Manila|SEA|117|530|5.7|60|1.3|145|D|0|0
TLS|626|TL|Timor-Leste|Dili|SEA|1.4|2.2|3.5|15|1.0|2|D|1|0
AUS|036|AU|Australia|Canberra|OCE|27.5|1950|2.1|50|2.0|60|D|1|0
NZL|554|NZ|New Zealand|Wellington|OCE|5.3|270|2.0|47|1.2|9|D|0|0
PNG|598|PG|Papua New Guinea|Port Moresby|OCE|10.6|33|3.5|50|0.3|4|D|1|0
FJI|242|FJ|Fiji|Suva|OCE|0.93|6|3.0|80|1.5|4|H|0|0
SLB|090|SB|Solomon Islands|Honiara|OCE|0.84|1.8|2.5|20|0|0|D|0|0
VUT|548|VU|Vanuatu|Port Vila|OCE|0.34|1.2|2.0|50|0|0|D|0|0
WSM|882|WS|Samoa|Apia|OCE|0.22|1.1|3.0|40|0|0|D|0|0
TON|776|TO|Tonga|Nukuʻalofa|OCE|0.10|0.6|2.0|40|1.0|0.6|D|0|0
KIR|296|KI|Kiribati|Tarawa|OCE|0.13|0.3|2.5|20|0|0|D|0|0
TUV|798|TV|Tuvalu|Funafuti|OCE|0.01|0.07|2.0|10|0|0|D|0|0
NRU|520|NR|Nauru|Yaren|OCE|0.012|0.16|1.5|30|0|0|D|0|0
FSM|583|FM|Micronesia|Palikir|OCE|0.11|0.5|1.0|15|0|0|D|0|0
MHL|584|MH|Marshall Islands|Majuro|OCE|0.04|0.3|2.0|25|0|0|D|0|0
PLW|585|PW|Palau|Ngerulmud|OCE|0.018|0.35|3.0|75|0|0|D|0|0
`;

export const COUNTRY_DEFS: CountryDef[] = RAW.trim().split('\n').map((line) => {
  const p = line.split('|');
  return {
    iso3: p[0], num: p[1], iso2: p[2], name: p[3], capital: p[4], region: p[5],
    pop: +p[6], gdp: +p[7], growth: +p[8], debt: +p[9], mil: +p[10], troops: +p[11],
    gov: p[12] as CountryDef['gov'], oil: p[13] === '1', nukes: +p[14],
  };
});

/** Map features that belong to a sovereign state (territories, dependencies). */
export const TERRITORY_OWNER: Record<string, string> = {
  '580': 'USA', '850': 'USA', '316': 'USA', '016': 'USA', '630': 'USA',
  '239': 'GBR', '086': 'GBR', '654': 'GBR', '612': 'GBR', '660': 'GBR', '238': 'GBR', '136': 'GBR',
  '060': 'GBR', '092': 'GBR', '796': 'GBR', '500': 'GBR', '832': 'GBR', '831': 'GBR', '833': 'GBR',
  '533': 'NLD', '531': 'NLD', '534': 'NLD',
  '666': 'FRA', '876': 'FRA', '663': 'FRA', '652': 'FRA', '258': 'FRA', '540': 'FRA', '260': 'FRA',
  '248': 'FIN', '304': 'DNK', '234': 'DNK', '446': 'CHN', '344': 'CHN', '570': 'NZL', '184': 'NZL',
  '334': 'AUS', '574': 'AUS',
  'Indian Ocean Ter.': 'AUS', 'Somaliland': 'SOM', 'Kosovo': 'XKX',
};
/** Features shown as disputed land that no player starts with. */
export const DISPUTED = new Set(['732', 'N. Cyprus', 'Siachen Glacier']);

/** Locations for states too small to see on a world map (lon, lat). */
export const MARKERS: Record<string, [number, number]> = {
  TUV: [179.2, -8.5], NRU: [166.93, -0.53], VAT: [12.45, 41.9], MCO: [7.42, 43.74], SMR: [12.46, 43.94],
  LIE: [9.55, 47.16], AND: [1.52, 42.51], MLT: [14.4, 35.9], SGP: [103.82, 1.35], BHR: [50.56, 26.07],
  MDV: [73.5, 4.2], KIR: [173, 1.4], MHL: [171.2, 7.1], FSM: [158.2, 6.9], PLW: [134.6, 7.5],
  TON: [-175.2, -21.2], WSM: [-172.1, -13.8], KNA: [-62.75, 17.3], ATG: [-61.8, 17.1], DMA: [-61.37, 15.4],
  LCA: [-60.98, 13.9], VCT: [-61.2, 13.25], GRD: [-61.68, 12.1], BRB: [-59.55, 13.18], SYC: [55.45, -4.6],
  MUS: [57.55, -20.25], COM: [43.33, -11.7], STP: [6.6, 0.25], CPV: [-23.6, 15.1], LUX: [6.13, 49.8],
};

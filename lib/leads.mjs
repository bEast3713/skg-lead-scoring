// Sample Jaipur property leads — ALL fictional demo data, labelled in UI.
// Phones are clearly fictional sequential numbers (+91-90000-0000x) in a
// plausible format so scoring treats them as reachable and Hot is visible;
// demo:true makes the UI disable Call/WhatsApp so nobody dials them.
// Sneha intentionally has no phone (unreachable Cold example).
export const SAMPLE_LEADS = [
  { demo:true, id:1, name:"Aarav Mehta", locality:"Vaishali Nagar", property:"3BHK Vaishali Nagar", budgetLakh:95, propertyPriceLakh:92, timeline:"immediate", loanPreApproved:true, siteVisits:2, brochureDownloads:1, replies:2, phone:"+91-90000-00001", preferredChannel:"WhatsApp", localityMatch:true, source:"referral" },
  { demo:true, id:2, name:"Priya Sharma", locality:"Malviya Nagar", property:"2BHK Malviya Nagar", budgetLakh:58, propertyPriceLakh:65, timeline:"1-3m", loanPreApproved:false, siteVisits:1, brochureDownloads:2, replies:1, phone:"+91-90000-00002", preferredChannel:"Call", localityMatch:true, source:"website" },
  { demo:true, id:3, name:"Rohan Gupta", locality:"Jagatpura", property:"3BHK Jagatpura", budgetLakh:70, propertyPriceLakh:78, timeline:"3-6m", loanPreApproved:true, siteVisits:0, brochureDownloads:1, replies:0, phone:"+91-90000-00003", preferredChannel:"WhatsApp", localityMatch:false, source:"portal" },
  { demo:true, id:4, name:"Sneha Verma", locality:"Mansarovar", property:"2BHK Mansarovar", budgetLakh:40, propertyPriceLakh:62, timeline:"exploring", loanPreApproved:false, siteVisits:0, brochureDownloads:0, replies:0, phone:"", preferredChannel:"", localityMatch:true, source:"ad" },
  { demo:true, id:5, name:"Karan Singh", locality:"C-Scheme", property:"4BHK C-Scheme", budgetLakh:210, propertyPriceLakh:195, timeline:"1-3m", loanPreApproved:true, siteVisits:1, brochureDownloads:1, replies:3, phone:"+91-90000-00005", preferredChannel:"Call", localityMatch:true, source:"walkin" },
  { demo:true, id:6, name:"Ananya Joshi", locality:"Vaishali Nagar", property:"3BHK Vaishali Nagar", budgetLakh:80, propertyPriceLakh:92, timeline:"immediate", loanPreApproved:false, siteVisits:1, brochureDownloads:0, replies:1, phone:"+91-90000-00006", preferredChannel:"WhatsApp", localityMatch:true, source:"portal" },
];

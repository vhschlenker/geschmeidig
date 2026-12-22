import './style.css';
import wissensbasis from './data/wissensbasis.json';

document.querySelector('#app').innerHTML = `
  <p>${wissensbasis.übungen.length} Übungen aus ${Object.keys(wissensbasis.quellen).length} Quellen geladen.</p>
`;

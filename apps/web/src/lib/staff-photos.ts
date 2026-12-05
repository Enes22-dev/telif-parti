// Bundled, allowlisted portraits. CMS media remains the preferred source.
const portraits:Readonly<Record<string,string>> = {
  "deneme-kisi-01": "/images/myk/deneme-kisi-01.webp",
  "deneme-kisi-02": "/images/myk/deneme-kisi-02.webp",
  "deneme-kisi-03": "/images/myk/deneme-kisi-03.webp",
  "deneme-kisi-04": "/images/myk/deneme-kisi-04.webp",
  "deneme-kisi-05": "/images/myk/deneme-kisi-05.webp",
  "deneme-kisi-06": "/images/myk/deneme-kisi-06.webp",
  "deneme-kisi-07": "/images/myk/deneme-kisi-07.webp",
  "deneme-kisi-08": "/images/myk/deneme-kisi-08.webp",
  "deneme-kisi-09": "/images/myk/deneme-kisi-09.webp",
  "deneme-kisi-10": "/images/myk/deneme-kisi-10.webp",
  "deneme-kisi-11": "/images/myk/deneme-kisi-11.webp",
  "deneme-kisi-12": "/images/myk/deneme-kisi-12.webp",
  "deneme-kisi-13": "/images/myk/deneme-kisi-13.webp"
};
export function staffPhoto(slug:string):string|null {return Object.hasOwn(portraits,slug)?portraits[slug]!:null;}

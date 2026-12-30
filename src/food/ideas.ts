import type { Recipe } from './types'

export const ideas: Recipe[] = [
  {
    id:'idea-tostada',name:'Tostada con palta y huevo',slot:'Desayuno',servings:2,minutes:12,
    ingredients:[
      {name:'Rebanada de pan integral',amount:2,unit:'unidad'},
      {name:'Palta',amount:1,unit:'unidad'},
      {name:'Huevo',amount:2,unit:'unidad'},
      {name:'Limón',amount:0.5,unit:'unidad'},
      {name:'Aceite de oliva',amount:1,unit:'cdta'},
      {name:'Sal',amount:0.25,unit:'cdta'}
    ],
    steps:'Tuesta las rebanadas de pan. Corta la palta en láminas y agrega el jugo de limón y la sal.\nCocina los huevos en una sartén con el aceite. Reparte la palta sobre las tostadas y coloca un huevo encima de cada una.'
  },
  {
    id:'idea-avena',name:'Avena con plátano',slot:'Desayuno',servings:2,minutes:10,
    ingredients:[
      {name:'Avena en hojuelas',amount:80,unit:'g'},
      {name:'Leche',amount:400,unit:'ml'},
      {name:'Plátano',amount:2,unit:'unidad'},
      {name:'Canela molida',amount:0.5,unit:'cdta'},
      {name:'Nueces',amount:20,unit:'g'}
    ],
    steps:'Calienta la leche con la avena y la mitad de la canela. Cocina a fuego bajo de 5 a 7 minutos, removiendo hasta que espese.\nSirve con el plátano en rodajas, las nueces picadas y el resto de la canela.'
  },
  {
    id:'idea-arroz',name:'Arroz con pollo',slot:'Almuerzo',servings:4,minutes:55,
    ingredients:[
      {name:'Presa de pollo',amount:4,unit:'unidad'},
      {name:'Arroz',amount:320,unit:'g'},
      {name:'Culantro',amount:60,unit:'g'},
      {name:'Cebolla roja',amount:1,unit:'unidad'},
      {name:'Diente de ajo',amount:2,unit:'unidad'},
      {name:'Ají amarillo molido',amount:2,unit:'cda'},
      {name:'Zanahoria',amount:1,unit:'unidad'},
      {name:'Arvejas',amount:100,unit:'g'},
      {name:'Pimiento rojo',amount:1,unit:'unidad'},
      {name:'Aceite de oliva',amount:2,unit:'cda'},
      {name:'Sal',amount:1,unit:'cdta'}
    ],
    steps:'Sazona el pollo con la mitad de la sal. Dóralo en una olla con el aceite y retíralo.\nEn la misma olla sofríe la cebolla picada, el ajo y el ají. Agrega el culantro licuado con un cuarto de taza de agua por porción, devuelve el pollo y cocina tapado a fuego bajo por 20 minutos.\nAñade el arroz, la zanahoria en cubos, las arvejas, el pimiento en tiras, el resto de la sal y media taza de agua caliente por porción. Tapa y cocina a fuego bajo hasta que el arroz esté graneado y el pollo completamente cocido.'
  },
  {
    id:'idea-quinua',name:'Ensalada de quinua',slot:'Almuerzo',servings:2,minutes:25,
    ingredients:[
      {name:'Quinua',amount:120,unit:'g'},
      {name:'Palta',amount:1,unit:'unidad'},
      {name:'Tomate',amount:2,unit:'unidad'},
      {name:'Pepino',amount:1,unit:'unidad'},
      {name:'Cebolla roja',amount:0.5,unit:'unidad'},
      {name:'Culantro',amount:10,unit:'g'},
      {name:'Limón',amount:1,unit:'unidad'},
      {name:'Aceite de oliva',amount:1,unit:'cda'},
      {name:'Sal',amount:0.25,unit:'cdta'}
    ],
    steps:'Enjuaga la quinua y cocínala en una taza de agua por porción hasta que esté tierna. Escurre y deja enfriar.\nCorta el tomate, el pepino y la palta. Mezcla con la quinua, la cebolla en pluma y el culantro picado. Aliña con jugo de limón, aceite y sal.'
  },
  {
    id:'idea-zapallo',name:'Crema de zapallo',slot:'Cena',servings:2,minutes:30,
    ingredients:[
      {name:'Zapallo macre',amount:500,unit:'g'},
      {name:'Papa amarilla',amount:1,unit:'unidad'},
      {name:'Cebolla roja',amount:0.5,unit:'unidad'},
      {name:'Diente de ajo',amount:1,unit:'unidad'},
      {name:'Leche',amount:100,unit:'ml'},
      {name:'Aceite de oliva',amount:1,unit:'cda'},
      {name:'Sal',amount:0.5,unit:'cdta'},
      {name:'Semillas de zapallo',amount:1,unit:'cda'}
    ],
    steps:'Sofríe la cebolla y el ajo picados con el aceite. Agrega el zapallo y la papa pelados y cortados en cubos, la sal y una taza de agua por porción.\nCocina hasta que estén suaves. Tritura con una batidora de mano, incorpora la leche y calienta a fuego bajo. Sirve con las semillas de zapallo.'
  },
  {
    id:'idea-yogur',name:'Yogur con frutas',slot:'Merienda',servings:2,minutes:5,
    ingredients:[
      {name:'Yogur natural',amount:300,unit:'g'},
      {name:'Fresas',amount:120,unit:'g'},
      {name:'Arándanos',amount:60,unit:'g'},
      {name:'Plátano',amount:1,unit:'unidad'},
      {name:'Granola',amount:40,unit:'g'}
    ],
    steps:'Lava las fresas y los arándanos. Corta las fresas y el plátano en rodajas.\nReparte el yogur en tazones, coloca las frutas encima y añade la granola justo antes de servir.'
  }
]

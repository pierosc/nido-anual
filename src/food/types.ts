export const slots=['Desayuno','Almuerzo','Cena','Merienda'] as const
export type Slot=typeof slots[number]
export const units=['unidad','g','kg','ml','l','taza','cda','cdta','paquete'] as const
export type Unit=typeof units[number]
export type Ingredient={name:string,amount:number,unit:Unit}
export type Recipe={id:string,name:string,slot:Slot,servings:number,ingredients:Ingredient[],minutes?:number,steps?:string}
// El menú conserva una copia para que editar el recetario no cambie las compras ya planeadas.
export type Meal={id:string,date:string,slot:Slot,servings:number,dish:Recipe}
export type Extra=Ingredient & {id:string,week:string}
export type Stock=Ingredient & {id:string,expiry?:string}
export type Food={meals:Meal[],recipes:Recipe[],extras:Extra[],pantry:Stock[],checks:Record<string,number>}
export type SaveFood=(next:Food)=>boolean
export type ShoppingLine=Ingredient & {key:string,checked:boolean,extraId?:string,total:number,sources:string[]}

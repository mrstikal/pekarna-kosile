import { Module } from '@nestjs/common';
import { IngredientsController } from './ingredients.controller';
import { IngredientsService } from './ingredients.service';
import { IntermediatesController } from './intermediates.controller';
import { IntermediatesService } from './intermediates.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { AllergensController, PublicCatalogController } from './public-catalog.controller';
import { RecipeBookService } from './recipe-book.service';

@Module({
  controllers: [
    IngredientsController,
    IntermediatesController,
    ProductsController,
    PublicCatalogController,
    AllergensController,
  ],
  providers: [RecipeBookService, IngredientsService, IntermediatesService, ProductsService],
  exports: [RecipeBookService, IngredientsService, IntermediatesService, ProductsService],
})
export class CatalogModule {}

import { Module } from '@nestjs/common';
import { IngredientsController } from './ingredients.controller';
import { IngredientsService } from './ingredients.service';
import { IntermediatesController } from './intermediates.controller';
import { IntermediatesService } from './intermediates.service';
import { RecipeBookService } from './recipe-book.service';

@Module({
  controllers: [IngredientsController, IntermediatesController],
  providers: [RecipeBookService, IngredientsService, IntermediatesService],
  exports: [RecipeBookService, IngredientsService, IntermediatesService],
})
export class CatalogModule {}

class AddManualMealTypeColumnToMeals < ActiveRecord::Migration[7.2]
  def up
    unless column_exists?(:meals, :manual_meal_type)
      add_column :meals, :manual_meal_type, :boolean, default: false, null: false
    end
  end

  def down
    if column_exists?(:meals, :manual_meal_type)
      remove_column :meals, :manual_meal_type
    end
  end
end

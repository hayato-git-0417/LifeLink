# PR #30 で schema.rb から manual_meal_type が消え、db:schema:load した環境で
# 「マイグレーションは実行済みなのに列がない」状態になったための補修。
# 列は 20261124000000 が持つものなので、down では何もしない。
class AddManualMealTypeColumnToMeals < ActiveRecord::Migration[7.2]
  def up
    return if column_exists?(:meals, :manual_meal_type)

    add_column :meals, :manual_meal_type, :boolean, default: false, null: false
  end

  def down
    # 補修用なので戻さない（列は元のマイグレーション側で管理）
  end
end

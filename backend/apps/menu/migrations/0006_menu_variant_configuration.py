from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [("menu", "0005_menu_group_configuration")]
    operations = [
        migrations.CreateModel(
            name="MenuVariantConfiguration",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("groups", models.JSONField(blank=True, default=list)),
                ("revision", models.PositiveIntegerField(default=0)),
                ("restaurant", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="menu_variant_configuration", to="restaurants.restaurant")),
            ],
        ),
    ]
